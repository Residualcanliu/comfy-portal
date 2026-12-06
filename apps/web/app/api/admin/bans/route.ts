import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";

import { getAdminSession } from "@/lib/admin-auth";
import { getDb, schema } from "@/lib/db";

const BanSchema = z.object({
  ip: z.string().min(1).max(64),
  reason: z.string().max(200).optional().default(""),
});

async function requireAdmin() {
  return Boolean(await getAdminSession());
}

export async function GET() {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  const rows = await getDb()
    .select()
    .from(schema.ipBans)
    .orderBy(desc(schema.ipBans.createdAt));
  return NextResponse.json(rows);
}

export async function POST(req: Request) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  const parsed = BanSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "格式不正确" }, { status: 400 });
  }
  await getDb()
    .insert(schema.ipBans)
    .values({
      ip: parsed.data.ip.trim(),
      reason: parsed.data.reason.trim() || null,
    })
    .onConflictDoNothing();
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  const ip = new URL(req.url).searchParams.get("ip")?.trim();
  if (!ip) {
    return NextResponse.json({ error: "缺少 ip" }, { status: 400 });
  }
  await getDb().delete(schema.ipBans).where(eq(schema.ipBans.ip, ip));
  return NextResponse.json({ ok: true });
}
