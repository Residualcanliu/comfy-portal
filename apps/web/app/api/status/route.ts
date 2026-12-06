import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";

import { getDb, schema } from "@/lib/db";
import { isWorkerOnline } from "@/lib/task-service";

export async function GET() {
  const db = getDb();

  const [worker] = await db
    .select()
    .from(schema.workerStatus)
    .where(eq(schema.workerStatus.id, 1))
    .limit(1);

  const [counts] = await db
    .select({
      queued: sql<number>`count(*) filter (where status = 'queued')::int`,
      running: sql<number>`count(*) filter (where status = 'running')::int`,
    })
    .from(schema.tasks);

  return NextResponse.json({
    worker_online: isWorkerOnline(worker?.lastSeen),
    comfyui_online: worker?.comfyuiOnline ?? false,
    queue_length: counts?.queued ?? 0,
    running_count: counts?.running ?? 0,
    last_seen: worker?.lastSeen ?? null,
  });
}
