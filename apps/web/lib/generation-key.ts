import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, gte, isNull, sql } from "drizzle-orm";

import { getDb, schema } from "./db";

export const KEY_TTL_MINUTES = 30;
export const KEY_MAX_FAILURES = 2;
export const KEY_LOCK_MINUTES = 30;

export function generateKey(): string {
  return `cp_${randomBytes(16).toString("hex")}`;
}

export function hashKey(raw: string): string {
  return createHash("sha256").update(raw.trim()).digest("hex");
}

async function failureCount(ip: string): Promise<number> {
  const since = new Date(Date.now() - KEY_LOCK_MINUTES * 60 * 1000);
  const [row] = await getDb()
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.generationKeyAttempts)
    .where(
      and(
        eq(schema.generationKeyAttempts.ip, ip),
        eq(schema.generationKeyAttempts.success, false),
        gte(schema.generationKeyAttempts.createdAt, since),
      ),
    );
  return row?.count ?? 0;
}

async function recordFailure(ip: string): Promise<void> {
  await getDb()
    .insert(schema.generationKeyAttempts)
    .values({ ip, success: false });
}

async function clearFailures(ip: string): Promise<void> {
  await getDb()
    .delete(schema.generationKeyAttempts)
    .where(eq(schema.generationKeyAttempts.ip, ip));
}

export type KeyCheck =
  | { valid: true; keyId: number; expiresAt: Date }
  | { valid: false; reason: "missing" | "locked" | "invalid" };

export async function validateKey(
  raw: string | null | undefined,
  ip: string,
): Promise<KeyCheck> {
  const key = (raw ?? "").trim();
  if (!key) return { valid: false, reason: "missing" };
  if ((await failureCount(ip)) >= KEY_MAX_FAILURES) {
    return { valid: false, reason: "locked" };
  }

  const [row] = await getDb()
    .select({
      id: schema.generationKeys.id,
      expiresAt: schema.generationKeys.expiresAt,
    })
    .from(schema.generationKeys)
    .where(
      and(
        eq(schema.generationKeys.keyHash, hashKey(key)),
        isNull(schema.generationKeys.usedAt),
        gt(schema.generationKeys.expiresAt, new Date()),
      ),
    )
    .limit(1);

  if (!row) {
    await recordFailure(ip);
    return { valid: false, reason: "invalid" };
  }

  await clearFailures(ip);
  return { valid: true, keyId: row.id, expiresAt: row.expiresAt };
}

/** 原子消费：任务创建时调用，成功后密钥立即失效。 */
export async function consumeKey(
  raw: string | null | undefined,
  ip: string,
): Promise<KeyCheck> {
  const key = (raw ?? "").trim();
  if (!key) return { valid: false, reason: "missing" };
  if ((await failureCount(ip)) >= KEY_MAX_FAILURES) {
    return { valid: false, reason: "locked" };
  }

  const [row] = await getDb()
    .update(schema.generationKeys)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(schema.generationKeys.keyHash, hashKey(key)),
        isNull(schema.generationKeys.usedAt),
        gt(schema.generationKeys.expiresAt, new Date()),
      ),
    )
    .returning({
      id: schema.generationKeys.id,
      expiresAt: schema.generationKeys.expiresAt,
    });

  if (!row) {
    await recordFailure(ip);
    return { valid: false, reason: "invalid" };
  }

  await clearFailures(ip);
  return { valid: true, keyId: row.id, expiresAt: row.expiresAt };
}

export async function lockedIps(): Promise<
  Array<{ ip: string; failures: number; lastAttempt: Date }>
> {
  const since = new Date(Date.now() - KEY_LOCK_MINUTES * 60 * 1000);
  return getDb()
    .select({
      ip: schema.generationKeyAttempts.ip,
      failures: sql<number>`count(*)::int`,
      lastAttempt: sql<Date>`max(${schema.generationKeyAttempts.createdAt})`,
    })
    .from(schema.generationKeyAttempts)
    .where(
      and(
        eq(schema.generationKeyAttempts.success, false),
        gte(schema.generationKeyAttempts.createdAt, since),
      ),
    )
    .groupBy(schema.generationKeyAttempts.ip)
    .having(sql`count(*) >= ${KEY_MAX_FAILURES}`);
}

export async function unlockIp(ip: string): Promise<void> {
  await getDb()
    .delete(schema.generationKeyAttempts)
    .where(eq(schema.generationKeyAttempts.ip, ip));
}
