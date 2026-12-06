import { getDb, schema } from "./db";

export interface AgentLogEntry {
  requestId: string;
  ip: string;
  userAgent?: string | null;
  endpoint: string;
  input?: string | null;
  model?: string | null;
  toolCalls?: unknown;
  output?: string | null;
  plan?: unknown;
  status: "ok" | "error" | "rate_limited" | "rejected";
  error?: string | null;
  latencyMs?: number | null;
  tokensIn?: number | null;
  tokensOut?: number | null;
  suspicious?: boolean;
  systemPromptVersion?: string | null;
}

export async function logAgent(entry: AgentLogEntry): Promise<void> {
  try {
    await getDb()
      .insert(schema.agentApilog)
      .values({
        ...entry,
        input: entry.input?.slice(0, 4000) ?? null,
        output: entry.output?.slice(0, 4000) ?? null,
        error: entry.error?.slice(0, 2000) ?? null,
        userAgent: entry.userAgent?.slice(0, 500) ?? null,
      });
  } catch (err) {
    console.error("agent log failed", err);
  }
}
