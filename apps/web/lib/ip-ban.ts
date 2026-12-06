import { eq } from "drizzle-orm";

import { getDb, schema } from "./db";

export async function isIpBanned(ip: string): Promise<boolean> {
  if (!ip) return false;
  const [row] = await getDb()
    .select({ ip: schema.ipBans.ip })
    .from(schema.ipBans)
    .where(eq(schema.ipBans.ip, ip))
    .limit(1);
  return Boolean(row);
}
