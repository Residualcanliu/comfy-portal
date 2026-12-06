import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";

import { getDb, schema } from "@/lib/db";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const taskId = Number(id);
  if (!Number.isInteger(taskId) || taskId <= 0) {
    return NextResponse.json({ error: "任务不存在" }, { status: 404 });
  }

  const db = getDb();
  const [task] = await db
    .select()
    .from(schema.tasks)
    .where(eq(schema.tasks.id, taskId))
    .limit(1);

  if (!task) {
    return NextResponse.json({ error: "任务不存在" }, { status: 404 });
  }

  const artifacts = await db
    .select()
    .from(schema.artifacts)
    .where(eq(schema.artifacts.taskId, taskId))
    .orderBy(asc(schema.artifacts.id));

  return NextResponse.json({
    id: task.id,
    status: task.status,
    progress: task.progress,
    current_node: task.currentNode,
    workflow_id: task.workflowId,
    error: task.error,
    created_at: task.createdAt,
    started_at: task.startedAt,
    finished_at: task.finishedAt,
    artifacts: artifacts.map((a) => ({
      id: a.id,
      url: a.url,
      width: a.width,
      height: a.height,
    })),
  });
}
