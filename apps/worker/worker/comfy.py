"""ComfyUI 客户端：POST /prompt + ws 跟踪进度（规格书 §6）。"""

from __future__ import annotations

import json
import time
import uuid
from collections.abc import Callable
from urllib.parse import urlparse

import httpx
from websockets.exceptions import ConnectionClosed
from websockets.sync.client import connect

from worker.config import settings


def _ws_url() -> str:
    u = urlparse(settings.comfyui_url)
    scheme = "wss" if u.scheme == "https" else "ws"
    return f"{scheme}://{u.netloc}/ws"


def submit_prompt(prompt_api: dict) -> tuple[str, str]:
    """POST /prompt，返回 (prompt_id, client_id)。"""
    client_id = uuid.uuid4().hex
    resp = httpx.post(
        f"{settings.comfyui_url}/prompt",
        json={"prompt": prompt_api, "client_id": client_id},
        timeout=30,
    )
    resp.raise_for_status()
    return resp.json()["prompt_id"], client_id


def _history_images(prompt_id: str) -> list[dict]:
    """读取 /history 中该 prompt 的产物，兜底 WebSocket 漏事件。"""
    try:
        resp = httpx.get(f"{settings.comfyui_url}/history/{prompt_id}", timeout=10)
        if resp.status_code != 200:
            return []
        entry = resp.json().get(prompt_id)
    except (httpx.HTTPError, ValueError):
        return []
    if not entry:
        return []
    images: list[dict] = []
    for node_output in (entry.get("outputs") or {}).values():
        images.extend(node_output.get("images") or [])
    return images


def track_progress(
    prompt_id: str,
    client_id: str,
    on_progress: Callable[[float, str, int, int], None],
) -> list[dict]:
    """连接 ws 跟踪进度，返回收集到的 image 输出列表（filename/subfolder/type）。"""
    images: list[dict] = []
    current_node = ""
    step, max_steps = 0, 1
    deadline = time.monotonic() + 15 * 60

    with connect(
        f"{_ws_url()}?clientId={client_id}",
        open_timeout=30,
        # ComfyUI 生成时主循环阻塞、来不及回 pong，默认 20s keepalive ping 会误判超时断开
        ping_interval=None,
    ) as ws:
        # 任务可能在 ws 建连前就已完成，先查一次历史
        existing = _history_images(prompt_id)
        if existing:
            return existing

        while True:
            if time.monotonic() > deadline:
                raise TimeoutError("ComfyUI 任务超时")
            try:
                raw = ws.recv(timeout=5)
            except TimeoutError:
                existing = _history_images(prompt_id)
                if existing:
                    images.extend(existing)
                    break
                continue
            except ConnectionClosed:
                existing = _history_images(prompt_id)
                if existing:
                    images.extend(existing)
                    break
                raise RuntimeError("ComfyUI WebSocket 连接已断开")

            msg = json.loads(raw)
            mtype = msg.get("type")
            data = msg.get("data", {})
            if mtype == "progress":
                # 直接用 KSampler 步数进度 0→100%，不依赖节点完成计数（更可靠）
                step = int(data.get("value", 0))
                max_steps = max(int(data.get("max", 1)), 1)
                pct = step / max_steps * 100
                on_progress(min(pct, 100.0), current_node or "KSampler", step, max_steps)
            elif mtype == "executing":
                if data.get("node"):
                    current_node = data["node"]
            elif mtype == "executed":
                images.extend(data.get("output", {}).get("images", []))
            elif mtype == "execution_success":
                images.extend(_history_images(prompt_id))
                break
            elif mtype == "execution_error":
                raise RuntimeError(json.dumps(data))

    seen: set[tuple] = set()
    unique: list[dict] = []
    for image in images:
        key = (image.get("filename"), image.get("subfolder"), image.get("type"))
        if key not in seen:
            seen.add(key)
            unique.append(image)
    return unique


def fetch_image(image: dict) -> bytes:
    """通过 ComfyUI /view 拉取产物原图。"""
    resp = httpx.get(
        f"{settings.comfyui_url}/view",
        params={
            "filename": image["filename"],
            "subfolder": image.get("subfolder", ""),
            "type": image.get("type", "output"),
        },
        timeout=60,
    )
    resp.raise_for_status()
    return resp.content
