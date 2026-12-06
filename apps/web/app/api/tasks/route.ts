import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { z } from "zod";

import { logAgent } from "@/lib/agent-log";
import { getDb, schema } from "@/lib/db";
import { isIpBanned } from "@/lib/ip-ban";
import { checkPrompt } from "@/lib/prompt";
import { clientIp, consumeQuota } from "@/lib/quota";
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
  const requestId = randomUUID();
  const ip = clientIp(req);
  const userAgent = req.headers.get("user-agent");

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

  if (await isIpBanned(ip)) {
    await logAgent({
      requestId,
      ip,
      userAgent,
      endpoint: "/api/tasks",
      input: prompt,
      status: "rejected",
      error: "IP banned",
    });
    return NextResponse.json({ error: "此 IP 已被禁止使用" }, { status: 403 });
  }

  const quota = await consumeQuota(ip, "generation");
  if (!quota.ok) {
    await logAgent({
      requestId,
      ip,
      userAgent,
      endpoint: "/api/tasks",
      input: prompt,
      plan: { workflow_id: wf.id, params: parsed.data.params },
      status: "rate_limited",
    });
    return NextResponse.json(
      { error: `今日生成次数已用完（每天 ${quota.limit} 次）` },
      { status: 429 },
    );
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

  await logAgent({
    requestId,
    ip,
    userAgent,
    endpoint: "/api/tasks",
    input: prompt,
    plan: { workflow_id: wf.id, params },
    status: "ok",
  });

  return NextResponse.json(task, { status: 201 });
}
