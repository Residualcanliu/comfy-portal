import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "@/lib/db";
import { checkPrompt } from "@/lib/prompt";
import { normalizeParams } from "@/lib/task-service";
import { getWorkflow } from "@/lib/workflows";

const CreateTaskSchema = z.object({
  workflow_id: z.string().min(1),
  params: z.record(z.unknown()),
});

export async function GET() {
  const db = getDb();
  const rows = await db
    .select({
      id: schema.tasks.id,
      status: schema.tasks.status,
      progress: schema.tasks.progress,
      workflowId: schema.tasks.workflowId,
      error: schema.tasks.error,
      createdAt: schema.tasks.createdAt,
      finishedAt: schema.tasks.finishedAt,
    })
    .from(schema.tasks)
    .orderBy(desc(schema.tasks.createdAt))
    .limit(30);

  return NextResponse.json(rows);
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = CreateTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }

  const wf = getWorkflow(parsed.data.workflow_id);
  if (!wf) {
    return NextResponse.json({ error: "工作流不存在" }, { status: 404 });
  }

  const prompt = String(parsed.data.params.prompt ?? "");
  if (!prompt.trim()) {
    return NextResponse.json({ error: "提示词不能为空" }, { status: 400 });
  }
  if (checkPrompt(prompt)) {
    return NextResponse.json({ error: "提示词包含违规内容，请修改后重试" }, { status: 400 });
  }

  const params = normalizeParams(wf, parsed.data.params);
  const db = getDb();
  const [task] = await db
    .insert(schema.tasks)
    .values({
      workflowId: wf.id,
      params,
      status: "queued",
    })
    .returning({
      id: schema.tasks.id,
      status: schema.tasks.status,
      createdAt: schema.tasks.createdAt,
    });

  return NextResponse.json(task, { status: 201 });
}
