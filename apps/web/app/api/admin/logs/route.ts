import { NextResponse } from "next/server";
import { and, desc, eq, sql, type SQL } from "drizzle-orm";

import { getAdminSession } from "@/lib/admin-auth";
import { getDb, schema } from "@/lib/db";

export async function GET(req: Request) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const url = new URL(req.url);
  const limit = Math.min(
    Math.max(Number(url.searchParams.get("limit") ?? 50), 1),
    100,
  );
  const offset = Math.max(Number(url.searchParams.get("offset") ?? 0), 0);
  const ip = url.searchParams.get("ip")?.trim() || "";
  const status = url.searchParams.get("status")?.trim() || "";

  const conditions: SQL[] = [];
  if (ip) conditions.push(eq(schema.agentApilog.ip, ip));
  if (status) conditions.push(eq(schema.agentApilog.status, status));
  const where = conditions.length ? and(...conditions) : undefined;

  const db = getDb();
  const rows = await db
    .select()
    .from(schema.agentApilog)
    .where(where)
    .orderBy(desc(schema.agentApilog.createdAt))
    .limit(limit)
    .offset(offset);

  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.agentApilog)
    .where(where);

  return NextResponse.json({
    rows,
    total: countRow?.count ?? 0,
    limit,
    offset,
  });
}
