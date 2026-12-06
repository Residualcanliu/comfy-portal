import { NextResponse } from "next/server";
import { z } from "zod";

import {
  ADMIN_COOKIE,
  ADMIN_TTL_SECONDS,
  createSessionToken,
  verifyCredentials,
} from "@/lib/admin-auth";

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

  if (!verifyCredentials(parsed.data.username, parsed.data.password)) {
    // 简单拖慢暴力尝试
    await new Promise((resolve) => setTimeout(resolve, 500));
    return NextResponse.json({ error: "账号或密码错误" }, { status: 401 });
  }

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
