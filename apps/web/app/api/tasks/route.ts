import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { z } from "zod";

import { logAgent } from "@/lib/agent-log";
import { getDb, schema } from "@/lib/db";
import { consumeKey, validateKey } from "@/lib/generation-key";
import { isIpBanned } from "@/lib/ip-ban";
import { checkPrompt } from "@/lib/prompt";
import { clientIp, consumeQuota } from "@/lib/quota";
import { normalizeParams } from "@/lib/task-service";
import { getWorkflow } from "@/lib/workflows";

const CreateTaskSchema = z.object({
  workflow_id: z.string().min(1),
  params: z.record(z.unknown()),
  generation_key: z.string().max(100).optional(),
});

function keyErrorMessage(reason: "missing" | "locked" | "invalid"): string {
  if (reason === "locked") return "密钥错误次数过多，请 30 分钟后再试";
  if (reason === "missing") return "需要一次性密钥才能创建任务";
  return "密钥无效、已过期或已被使用";
}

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

  const keyCheck = await validateKey(parsed.data.generation_key, ip);
  if (!keyCheck.valid) {
    const message = keyErrorMessage(keyCheck.reason);
    await logAgent({
      requestId,
      ip,
      userAgent,
      endpoint: "/api/tasks",
      input: prompt,
      status: "rejected",
      error: message,
    });
    return NextResponse.json(
      { error: message },
      { status: keyCheck.reason === "locked" ? 429 : 403 },
    );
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

  const consumed = await consumeKey(parsed.data.generation_key, ip);
  if (!consumed.valid) {
    const message = keyErrorMessage(consumed.reason);
    await logAgent({
      requestId,
      ip,
      userAgent,
      endpoint: "/api/tasks",
      input: prompt,
      status: "rejected",
      error: message,
    });
    return NextResponse.json(
      { error: message },
      { status: consumed.reason === "locked" ? 429 : 403 },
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
