import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";

import { getAdminSession } from "@/lib/admin-auth";
import { getDb, schema } from "@/lib/db";
import {
  generateKey,
  hashKey,
  KEY_TTL_MINUTES,
  lockedIps,
} from "@/lib/generation-key";

export async function GET() {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const now = new Date();
  const rows = await getDb()
    .select({
      id: schema.generationKeys.id,
      expiresAt: schema.generationKeys.expiresAt,
      usedAt: schema.generationKeys.usedAt,
      createdAt: schema.generationKeys.createdAt,
      createdBy: schema.generationKeys.createdBy,
      note: schema.generationKeys.note,
    })
    .from(schema.generationKeys)
    .orderBy(desc(schema.generationKeys.createdAt))
    .limit(100);

  return NextResponse.json({
    keys: rows.map((row) => ({
      ...row,
      status: row.usedAt
        ? "used"
        : row.expiresAt < now
          ? "expired"
          : "unused",
    })),
    locked_ips: await lockedIps(),
  });
}

export async function POST() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const raw = generateKey();
  const expiresAt = new Date(Date.now() + KEY_TTL_MINUTES * 60 * 1000);
  const [row] = await getDb()
    .insert(schema.generationKeys)
    .values({
      keyHash: hashKey(raw),
      expiresAt,
      createdBy: session.user,
    })
    .returning({
      id: schema.generationKeys.id,
      expiresAt: schema.generationKeys.expiresAt,
    });

  const res = NextResponse.json(
    {
      key: raw,
      id: row.id,
      expires_at: row.expiresAt,
      ttl_minutes: KEY_TTL_MINUTES,
    },
    { status: 201 },
  );
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export async function DELETE(req: Request) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "缺少 id" }, { status: 400 });
  }
  await getDb()
    .delete(schema.generationKeys)
    .where(eq(schema.generationKeys.id, id));
  return new NextResponse(null, { status: 204 });
}
