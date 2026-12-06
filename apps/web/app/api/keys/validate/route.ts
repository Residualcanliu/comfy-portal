import { NextResponse } from "next/server";
import { z } from "zod";

import { validateKey } from "@/lib/generation-key";
import { clientIp } from "@/lib/quota";

const KeySchema = z.object({
  key: z.string().min(1).max(100),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = KeySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "请输入一次性密钥" }, { status: 400 });
  }

  const ip = clientIp(req);
  const result = await validateKey(parsed.data.key, ip);
  if (result.valid) {
    return NextResponse.json({
      valid: true,
      expires_at: result.expiresAt,
    });
  }

  const messages = {
    missing: "请输入一次性密钥",
    invalid: "密钥无效、已过期或已被使用",
    locked: "密钥错误次数过多，请 30 分钟后再试",
  } as const;

  return NextResponse.json(
    { valid: false, error: messages[result.reason] },
    { status: result.reason === "locked" ? 429 : 403 },
  );
}
