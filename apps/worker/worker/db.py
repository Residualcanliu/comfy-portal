"""PostgreSQL 队列与状态写入（Neon，psycopg3）。"""

from __future__ import annotations

import logging

import psycopg
from psycopg.rows import dict_row

logger = logging.getLogger(__name__)


class Database:
    def __init__(self, dsn: str) -> None:
        self.dsn = dsn
        self.conn: psycopg.Connection | None = None

    def _conn(self) -> psycopg.Connection:
        if self.conn is None or self.conn.closed:
            self.conn = psycopg.connect(
                self.dsn, row_factory=dict_row, autocommit=False
            )
        return self.conn

    def _execute(
        self,
        sql: str,
        params: tuple | dict | None = None,
        fetch: bool = False,
    ) -> dict | None:
        conn = self._conn()
        try:
            with conn.cursor() as cur:
                cur.execute(sql, params)
                row = cur.fetchone() if fetch else None
            conn.commit()
            return row
        except Exception:
            conn.rollback()
            raise

    def claim_task(self, worker_id: str, lease_minutes: int) -> dict | None:
        return self._execute(
            """
            WITH picked AS (
                SELECT id FROM tasks
                WHERE status = 'queued'
                ORDER BY created_at
                FOR UPDATE SKIP LOCKED
                LIMIT 1
            )
            UPDATE tasks t
            SET status = 'running',
                started_at = now(),
                progress = 0,
                error = NULL,
                locked_by = %s,
                locked_until = now() + make_interval(mins => %s),
                last_progress_at = now()
            FROM picked
            WHERE t.id = picked.id
            RETURNING t.*;
            """,
            (worker_id, lease_minutes),
            fetch=True,
        )

    def recover_stale(self, max_attempts: int) -> None:
        self._execute(
            """
            UPDATE tasks
            SET status = CASE WHEN attempt + 1 >= %s THEN 'failed' ELSE 'queued' END,
                attempt = attempt + 1,
                error = CASE WHEN attempt + 1 >= %s
                             THEN '任务超时，重试次数耗尽' ELSE NULL END,
                finished_at = CASE WHEN attempt + 1 >= %s THEN now() ELSE NULL END,
                locked_by = NULL,
                locked_until = NULL,
                progress = 0
            WHERE status = 'running' AND locked_until < now()
            """,
            (max_attempts, max_attempts, max_attempts),
        )

    def heartbeat(self, worker_id: str, comfyui_online: bool) -> None:
        self._execute(
            """
            INSERT INTO worker_status (id, last_seen, comfyui_online, hostname, version)
            VALUES (1, now(), %s, %s, 'v2')
            ON CONFLICT (id) DO UPDATE
            SET last_seen = now(),
                comfyui_online = EXCLUDED.comfyui_online,
                hostname = EXCLUDED.hostname,
                version = EXCLUDED.version
            """,
            (comfyui_online, worker_id),
        )

    def update_progress(self, task_id: int, progress: int, node: str | None) -> None:
        self._execute(
            """
            UPDATE tasks
            SET progress = %s, current_node = %s, last_progress_at = now()
            WHERE id = %s
            """,
            (progress, node, task_id),
        )

    def complete(self, task_id: int) -> None:
        self._execute(
            """
            UPDATE tasks
            SET status = 'success', progress = 100, finished_at = now(),
                locked_by = NULL, locked_until = NULL
            WHERE id = %s
            """,
            (task_id,),
        )

    def fail(self, task_id: int, error: str) -> None:
        self._execute(
            """
            UPDATE tasks
            SET status = 'failed', error = %s, finished_at = now(),
                locked_by = NULL, locked_until = NULL
            WHERE id = %s
            """,
            (error[:2000], task_id),
        )

    def insert_artifact(
        self,
        task_id: int,
        r2_key: str,
        url: str,
        width: int,
        height: int,
        size_bytes: int,
    ) -> None:
        self._execute(
            """
            INSERT INTO artifacts (task_id, r2_key, url, width, height, size_bytes)
            VALUES (%s, %s, %s, %s, %s, %s)
            """,
            (task_id, r2_key, url, width, height, size_bytes),
        )
