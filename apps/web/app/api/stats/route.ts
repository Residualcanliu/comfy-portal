import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";

import { getDb, schema } from "@/lib/db";

export async function GET() {
  const db = getDb();

  const [totals] = await db
    .select({
      tasks: sql<number>`count(*)::int`,
      success: sql<number>`count(*) filter (where status = 'success')::int`,
      failed: sql<number>`count(*) filter (where status = 'failed')::int`,
      cancelled: sql<number>`count(*) filter (where status = 'cancelled')::int`,
    })
    .from(schema.tasks);

  const [artifacts] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.artifacts);

  const [avg] = await db
    .select({
      seconds: sql<number | null>`avg(extract(epoch from (finished_at - started_at)))`,
    })
    .from(schema.tasks)
    .where(
      sql`${schema.tasks.status} = 'success' and ${schema.tasks.startedAt} is not null and ${schema.tasks.finishedAt} is not null`,
    );

  const dailyRows = await db
    .select({
      day: sql<string>`to_char(${schema.tasks.createdAt} at time zone 'Asia/Shanghai', 'YYYY-MM-DD')`,
      success: sql<number>`count(*) filter (where ${schema.tasks.status} = 'success')::int`,
      failed: sql<number>`count(*) filter (where ${schema.tasks.status} = 'failed')::int`,
    })
    .from(schema.tasks)
    .groupBy(sql`1`)
    .orderBy(sql`1 desc`)
    .limit(14);

  const finished = (totals?.success ?? 0) + (totals?.failed ?? 0);

  return NextResponse.json({
    totals: {
      tasks: totals?.tasks ?? 0,
      success: totals?.success ?? 0,
      failed: totals?.failed ?? 0,
      cancelled: totals?.cancelled ?? 0,
      artifacts: artifacts?.count ?? 0,
    },
    success_rate: finished ? Number(((totals!.success / finished) as number).toFixed(3)) : null,
    avg_duration_seconds: avg?.seconds != null ? Number(Number(avg.seconds).toFixed(1)) : null,
    daily: dailyRows.reverse(),
  });
}
