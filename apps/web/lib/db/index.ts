import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

import * as schema from "./schema";

type Db = ReturnType<typeof drizzle<typeof schema>>;

let cached: Db | null = null;

/**
 * 延迟初始化：构建阶段没有 DATABASE_URL 也不会炸，只有真正执行查询时才要求。
 * Neon 用 HTTP driver，适合 Vercel Serverless；不要在 Route Handler 外长期持有连接。
 */
export function getDb(): Db {
  if (cached) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  cached = drizzle(neon(url), { schema });
  return cached;
}

export { schema };
