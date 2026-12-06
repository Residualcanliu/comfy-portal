import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";

import { getAdminSession } from "@/lib/admin-auth";
import { getDb, schema } from "@/lib/db";
import { deleteImage, uploadImage } from "@/lib/r2";

export const runtime = "nodejs";

function sniffImage(buffer: Buffer): { ext: string; contentType: string } | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { ext: "jpg", contentType: "image/jpeg" };
  }
  if (
    buffer.length >= 8 &&
    buffer
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return { ext: "png", contentType: "image/png" };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString() === "RIFF" &&
    buffer.subarray(8, 12).toString() === "WEBP"
  ) {
    return { ext: "webp", contentType: "image/webp" };
  }
  return null;
}

async function isAdmin(): Promise<boolean> {
  return Boolean(await getAdminSession());
}

export async function GET() {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  const rows = await getDb()
    .select()
    .from(schema.artifacts)
    .orderBy(desc(schema.artifacts.createdAt))
    .limit(200);
  return NextResponse.json(rows);
}

export async function POST(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const form = await req.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ error: "格式不正确" }, { status: 400 });
  }

  const file = form.get("file");
  const width = Number(form.get("width") ?? 0);
  const height = Number(form.get("height") ?? 0);
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "缺少图片" }, { status: 400 });
  }
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return NextResponse.json({ error: "图片尺寸不正确" }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const info = sniffImage(buffer);
  if (!info) {
    return NextResponse.json(
      { error: "仅支持 JPEG / PNG / WebP" },
      { status: 415 },
    );
  }

  const key = `artifacts/upload_${randomUUID()}.${info.ext}`;
  let url: string;
  try {
    url = await uploadImage(key, buffer, info.contentType);
  } catch (err) {
    console.error("R2 upload failed", err);
    return NextResponse.json({ error: "上传到 R2 失败" }, { status: 502 });
  }

  const [row] = await getDb()
    .insert(schema.artifacts)
    .values({
      taskId: null,
      r2Key: key,
      url,
      width: Math.round(width),
      height: Math.round(height),
      sizeBytes: buffer.length,
    })
    .returning();

  return NextResponse.json(row, { status: 201 });
}

export async function DELETE(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "缺少 id" }, { status: 400 });
  }

  const db = getDb();
  const [row] = await db
    .select()
    .from(schema.artifacts)
    .where(eq(schema.artifacts.id, id))
    .limit(1);
  if (!row) {
    return NextResponse.json({ error: "作品不存在" }, { status: 404 });
  }

  try {
    await deleteImage(row.r2Key);
  } catch (err) {
    // R2 删除失败不阻塞数据库清理，避免管理页卡死
    console.error("R2 delete failed", err);
  }
  await db.delete(schema.artifacts).where(eq(schema.artifacts.id, id));
  return new NextResponse(null, { status: 204 });
}
