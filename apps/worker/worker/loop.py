"""Worker 主循环：Postgres 队列 + ComfyUI + R2。"""

from __future__ import annotations

import logging
import time
import uuid

import httpx

from worker.comfy import fetch_image, submit_prompt, track_progress
from worker.config import settings
from worker.db import Database
from worker.media import compress
from worker.r2 import upload_image
from worker.workflows import get_workflow, resolve_prompt_api

logger = logging.getLogger(__name__)
db = Database(settings.database_url)


def comfy_online() -> bool:
    try:
        resp = httpx.get(f"{settings.comfyui_url}/system_stats", timeout=5)
        return resp.status_code == 200
    except (httpx.HTTPError, OSError):
        return False


def process(task: dict) -> None:
    task_id = task["id"]
    workflow_id = task["workflow_id"]
    wf = get_workflow(workflow_id)
    if wf is None:
        db.fail(task_id, f"未知工作流: {workflow_id}")
        return

    resolved = resolve_prompt_api(wf["prompt_api"], wf["slots"], task["params"])
    prompt_id, client_id = submit_prompt(resolved)
    logger.info("submitted task %s prompt %s", task_id, prompt_id)
    db.update_progress(task_id, 0, "submitted")

    last = {"pct": -1.0, "ts": 0.0}

    def on_progress(pct: float, node: str, step: int, max_steps: int) -> None:
        now = time.monotonic()
        if pct - last["pct"] >= 1 or now - last["ts"] >= 1:
            last["pct"] = pct
            last["ts"] = now
            db.update_progress(task_id, int(pct), node)

    images = track_progress(prompt_id, client_id, on_progress)
    for image in images:
        raw = fetch_image(image)
        compressed, width, height = compress(raw)
        key = f"artifacts/{task_id}_{uuid.uuid4().hex[:8]}.jpg"
        url = upload_image(compressed, key)
        db.insert_artifact(task_id, key, url, width, height, len(compressed))
        logger.info("artifact uploaded: task=%s key=%s", task_id, key)

    db.complete(task_id)


def main() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    if not settings.database_url:
        raise SystemExit("DATABASE_URL is not set")
    logger.info("worker started: %s", settings.worker_id)

    while True:
        try:
            db.recover_stale(settings.max_attempts)
            online = comfy_online()
            db.heartbeat(settings.worker_id, online)

            if online:
                task = db.claim_task(settings.worker_id, settings.lease_minutes)
                if task:
                    logger.info("claimed task %s (%s)", task["id"], task["workflow_id"])
                    try:
                        process(task)
                    except Exception as exc:
                        logger.exception("task %s failed", task["id"])
                        db.fail(task["id"], str(exc))
                    continue

            time.sleep(settings.poll_interval)
        except Exception:
            logger.exception("worker loop error")
            time.sleep(3)


if __name__ == "__main__":
    main()
