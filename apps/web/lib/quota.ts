import { sql } from "drizzle-orm";

import { getDb, schema } from "./db";

export type QuotaKind = "generation" | "chat";

function envLimit(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

// 测试期默认放宽；正式上线通过环境变量收紧，建议 generation=5 / chat=20
export const QUOTA_LIMITS: Record<QuotaKind, number> = {
  generation: envLimit("AGENT_GENERATION_DAILY_LIMIT", 100),
  chat: envLimit("AGENT_CHAT_DAILY_LIMIT", 1000),
};

/** 取客户端 IP：优先 Cloudflare，其次标准代理头。 */
export function clientIp(req: Request): string {
  const headers = req.headers;
  const cf = headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const xff = headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim() || "unknown";
  return headers.get("x-real-ip")?.trim() || "unknown";
}

/** 按北京时间计算日期，key 天然按天隔离。 */
export function todayShanghai(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export async function consumeQuota(
  ip: string,
  kind: QuotaKind,
): Promise<{ ok: boolean; used: number; limit: number }> {
  const db = getDb();
  const day = todayShanghai();
  const limit = QUOTA_LIMITS[kind];

  const [row] = await db
    .insert(schema.agentUsage)
    .values({ ip, day, kind, count: 1 })
    .onConflictDoUpdate({
      target: [
        schema.agentUsage.ip,
        schema.agentUsage.day,
        schema.agentUsage.kind,
      ],
      set: { count: sql`${schema.agentUsage.count} + 1` },
    })
    .returning({ count: schema.agentUsage.count });

  const used = row?.count ?? 0;
  return { ok: used <= limit, used, limit };
}
