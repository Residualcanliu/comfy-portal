"""把旧 ComfyPortal 的任务/作品迁移到 v2（Neon + R2）。

用法（仓库根目录）：
    python scripts/migrate_legacy.py --dry-run
    python scripts/migrate_legacy.py

读取：
    ../backup/db.sql
    ../backup/artifacts.tar.gz
    apps/worker/.env（DATABASE_URL / R2_*）

旧 workflow_id：1=SDXL, 2=FLUX, 3=SD1.5
"""

from __future__ import annotations

import argparse
import json
import os
import tarfile
from pathlib import Path

import boto3
import psycopg
from botocore.config import Config

ROOT = Path(__file__).resolve().parents[1]
DUMP = ROOT.parent / "backup" / "db.sql"
TAR = ROOT.parent / "backup" / "artifacts.tar.gz"

WORKFLOW_MAP = {"1": "sdxl", "2": "flux", "3": "sd15"}


def load_env(path: Path) -> None:
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip())


def parse_copy(dump: str, table: str) -> list[dict[str, str | None]]:
    lines = dump.splitlines()
    start = None
    columns: list[str] = []
    marker = f"COPY public.{table} ("
    for i, line in enumerate(lines):
        if line.startswith(marker) and " FROM stdin;" in line:
            columns = [
                c.strip().strip('"')
                for c in line.split("(", 1)[1].split(")", 1)[0].split(",")
            ]
            start = i + 1
            break
    if start is None:
        return []

    rows: list[dict[str, str | None]] = []
    for line in lines[start:]:
        if line == "\\.":
            break
        if not line:
            continue
        rows.append(dict(zip(columns, _split_copy_line(line))))
    return rows


def _split_copy_line(line: str) -> list[str | None]:
    fields: list[str] = []
    current: list[str] = []
    escapes = {
        "t": "\t",
        "n": "\n",
        "r": "\r",
        "\\": "\\",
        "b": "\b",
        "f": "\f",
        "v": "\v",
    }
    i = 0
    while i < len(line):
        ch = line[i]
        if ch == "\\" and i + 1 < len(line):
            nxt = line[i + 1]
            if nxt == "N":
                current.append("\x00")
            else:
                current.append(escapes.get(nxt, nxt))
            i += 2
            continue
        if ch == "\t":
            fields.append("".join(current))
            current = []
            i += 1
            continue
        current.append(ch)
        i += 1
    fields.append("".join(current))
    return [None if f == "\x00" else f for f in fields]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    load_env(ROOT / "apps/worker/.env")

    if not DUMP.exists() or not TAR.exists():
        raise SystemExit(f"备份不存在：{DUMP} / {TAR}")

    tasks = parse_copy(DUMP.read_text(encoding="utf-8"), "tasks")
    artifacts = parse_copy(DUMP.read_text(encoding="utf-8"), "artifacts")
    print(f"解析到 tasks={len(tasks)} artifacts={len(artifacts)}")

    if args.dry_run:
        for t in tasks[:3]:
            print("task", t["id"], t["status"], t["workflow_id"], t["created_at"])
        for a in artifacts[:3]:
            print("artifact", a["id"], a["filename"], a["task_id"])
        return

    dsn = os.environ.get("DATABASE_URL")
    if not dsn:
        raise SystemExit("DATABASE_URL 未设置（apps/worker/.env）")

    endpoint = os.environ["R2_ENDPOINT"]
    bucket = os.environ["R2_BUCKET"]
    public_base = os.environ["R2_PUBLIC_BASE_URL"].rstrip("/")

    s3 = boto3.client(
        "s3",
        endpoint_url=endpoint,
        aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
        aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
        region_name="auto",
        config=Config(signature_version="s3v4"),
    )

    filenames = {a["filename"] for a in artifacts if a.get("filename")}
    uploaded = 0
    with tarfile.open(TAR) as tar:
        for name in filenames:
            try:
                member = tar.getmember(f"artifacts/{name}")
            except KeyError:
                print(f"跳过（tar 中不存在）：{name}")
                continue
            data = tar.extractfile(member)
            if data is None:
                continue
            s3.put_object(
                Bucket=bucket,
                Key=f"artifacts/{name}",
                Body=data.read(),
                ContentType="image/jpeg",
            )
            uploaded += 1
    print(f"已上传 R2：{uploaded}")

    with psycopg.connect(dsn) as conn, conn.cursor() as cur:
        for t in tasks:
            params = t.get("params") or "{}"
            try:
                json.loads(params)
            except json.JSONDecodeError:
                params = "{}"
            cur.execute(
                """
                INSERT INTO tasks (
                    id, status, workflow_id, params, progress, attempt, error,
                    comfy_prompt_id, created_at, started_at, finished_at
                )
                VALUES (%s, %s, %s, %s::jsonb, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (id) DO NOTHING
                """,
                (
                    int(t["id"]),
                    t["status"],
                    WORKFLOW_MAP.get(t.get("workflow_id") or "", "sdxl"),
                    params,
                    100 if t["status"] == "success" else 0,
                    int(t.get("attempt") or 0),
                    t.get("error"),
                    t.get("comfy_prompt_id"),
                    t.get("created_at"),
                    t.get("started_at"),
                    t.get("finished_at"),
                ),
            )

        for a in artifacts:
            filename = a.get("filename")
            if not filename:
                continue
            key = f"artifacts/{filename}"
            cur.execute(
                """
                INSERT INTO artifacts (
                    id, task_id, r2_key, url, width, height, size_bytes, created_at
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (id) DO NOTHING
                """,
                (
                    int(a["id"]),
                    int(a["task_id"]),
                    key,
                    f"{public_base}/{key}",
                    int(a.get("width") or 0),
                    int(a.get("height") or 0),
                    int(a.get("size_bytes") or 0),
                    a.get("created_at"),
                ),
            )

        cur.execute(
            "SELECT setval(pg_get_serial_sequence('tasks','id'), "
            "COALESCE((SELECT max(id) FROM tasks), 1))"
        )
        cur.execute(
            "SELECT setval(pg_get_serial_sequence('artifacts','id'), "
            "COALESCE((SELECT max(id) FROM artifacts), 1))"
        )
        conn.commit()

    print("迁移完成")


if __name__ == "__main__":
    main()
