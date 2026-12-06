"""打印本机 worker / ComfyUI / 队列状态。"""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

import psycopg
from psycopg.rows import dict_row

ROOT = Path(__file__).resolve().parents[2]
ENV = ROOT / "apps" / "worker" / ".env"


def read_env() -> dict[str, str]:
    data: dict[str, str] = {}
    if not ENV.exists():
        return data
    for line in ENV.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        data[key.strip()] = value.strip().strip('"').strip("'")
    return data


def main() -> None:
    env = read_env()
    dsn = env.get("DATABASE_URL")
    if not dsn:
        print("DATABASE_URL 未配置（apps/worker/.env）")
        return

    with psycopg.connect(dsn, row_factory=dict_row) as conn, conn.cursor() as cur:
        cur.execute(
            "select last_seen, comfyui_online, hostname from worker_status where id = 1"
        )
        worker = cur.fetchone()
        cur.execute("select count(*) as n from tasks where status = 'queued'")
        queued = cur.fetchone()["n"]
        cur.execute("select count(*) as n from tasks where status = 'running'")
        running = cur.fetchone()["n"]

    if not worker:
        print("worker: 从未上报")
    else:
        last_seen = worker["last_seen"]
        if last_seen.tzinfo is None:
            last_seen = last_seen.replace(tzinfo=timezone.utc)
        age = (datetime.now(timezone.utc) - last_seen).total_seconds()
        state = "在线" if age < 60 else "离线"
        print(f"worker: {state}（{age:.0f}s 前心跳，主机 {worker['hostname']}）")
        print(f"comfyui: {'在线' if worker['comfyui_online'] else '未就绪'}")

    print(f"队列: queued={queued} running={running}")


if __name__ == "__main__":
    main()
