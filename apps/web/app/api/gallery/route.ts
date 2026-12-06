import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";

import { getDb, schema } from "@/lib/db";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 48), 100);
  const offset = Math.max(Number(url.searchParams.get("offset") ?? 0), 0);

  const db = getDb();
  const rows = await db
    .select({
      id: schema.artifacts.id,
      taskId: schema.artifacts.taskId,
      url: schema.artifacts.url,
      width: schema.artifacts.width,
      height: schema.artifacts.height,
      createdAt: schema.artifacts.createdAt,
    })
    .from(schema.artifacts)
    .orderBy(desc(schema.artifacts.createdAt))
    .limit(limit)
    .offset(offset);

  return NextResponse.json(rows);
}
