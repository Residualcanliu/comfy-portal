import { NextResponse } from "next/server";
import { and, eq, gte, sql } from "drizzle-orm";
import { z } from "zod";

import {
  ADMIN_COOKIE,
  ADMIN_TTL_SECONDS,
  createSessionToken,
  verifyCredentials,
} from "@/lib/admin-auth";
import { getDb, schema } from "@/lib/db";
import { clientIp } from "@/lib/quota";

const LoginSchema = z.object({
  username: z.string().min(1).max(100),
  password: z.string().min(1).max(200),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "格式不正确" }, { status: 400 });
  }

  const ip = clientIp(req);
  const db = getDb();
  const windowStart = new Date(Date.now() - 15 * 60 * 1000);
  const [failures] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.adminLoginAttempts)
    .where(
      and(
        eq(schema.adminLoginAttempts.ip, ip),
        eq(schema.adminLoginAttempts.success, false),
        gte(schema.adminLoginAttempts.createdAt, windowStart),
      ),
    );

  if ((failures?.count ?? 0) >= 5) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    return NextResponse.json(
      { error: "尝试次数过多，请 15 分钟后再试" },
      { status: 429 },
    );
  }

  if (!verifyCredentials(parsed.data.username, parsed.data.password)) {
    await db
      .insert(schema.adminLoginAttempts)
      .values({ ip, success: false });
    // 简单拖慢暴力尝试
    await new Promise((resolve) => setTimeout(resolve, 500));
    return NextResponse.json({ error: "账号或密码错误" }, { status: 401 });
  }

  // 登录成功，清空该 IP 的失败记录
  await db
    .delete(schema.adminLoginAttempts)
    .where(eq(schema.adminLoginAttempts.ip, ip));

  const token = createSessionToken(parsed.data.username);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ADMIN_TTL_SECONDS,
  });
  return res;
}
