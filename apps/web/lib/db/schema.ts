import {
  bigint,
  bigserial,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const tasks = pgTable(
  "tasks",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    status: text("status").notNull().default("queued"),
    workflowId: text("workflow_id").notNull(),
    params: jsonb("params").$type<Record<string, unknown>>().notNull(),
    progress: integer("progress").notNull().default(0),
    currentNode: text("current_node"),
    attempt: integer("attempt").notNull().default(0),
    error: text("error"),
    comfyPromptId: text("comfy_prompt_id"),
    lockedBy: text("locked_by"),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    lastProgressAt: timestamp("last_progress_at", { withTimezone: true }),
  },
  (t) => [
    index("tasks_status_created_idx").on(t.status, t.createdAt),
    index("tasks_status_locked_idx").on(t.status, t.lockedUntil),
  ],
);

export const artifacts = pgTable(
  "artifacts",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    taskId: bigint("task_id", { mode: "number" }).references(() => tasks.id, {
      onDelete: "cascade",
    }),
    r2Key: text("r2_key").notNull(),
    url: text("url").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("artifacts_task_idx").on(t.taskId)],
);

export const workerStatus = pgTable("worker_status", {
  id: integer("id").primaryKey().default(1),
  lastSeen: timestamp("last_seen", { withTimezone: true })
    .notNull()
    .defaultNow(),
  comfyuiOnline: boolean("comfyui_online").notNull().default(false),
  hostname: text("hostname"),
  version: text("version"),
});

export const agentRuns = pgTable("agent_runs", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  input: text("input").notNull(),
  model: text("model").notNull(),
  output: jsonb("output").$type<Record<string, unknown>>(),
  hostOnline: boolean("host_online").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** 每 IP 每天的 Agent 使用量：kind = generation | chat */
export const agentUsage = pgTable(
  "agent_usage",
  {
    ip: text("ip").notNull(),
    day: date("day", { mode: "string" }).notNull(),
    kind: text("kind").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.ip, t.day, t.kind] })],
);

/** 一次性生成密钥（只存哈希，30 分钟有效，单次使用） */
export const generationKeys = pgTable(
  "generation_keys",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    keyHash: text("key_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdBy: text("created_by"),
    note: text("note"),
  },
  (t) => [index("generation_keys_expires_idx").on(t.expiresAt)],
);

/** 密钥验证失败记录（按 IP 2 次 / 30 分钟锁定） */
export const generationKeyAttempts = pgTable(
  "generation_key_attempts",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    ip: text("ip").notNull(),
    success: boolean("success").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("generation_key_attempts_ip_created_idx").on(t.ip, t.createdAt)],
);

/** 后台登录失败记录（用于 15 分钟 / 5 次锁定） */
export const adminLoginAttempts = pgTable(
  "admin_login_attempts",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    ip: text("ip").notNull(),
    success: boolean("success").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("admin_login_attempts_ip_created_idx").on(t.ip, t.createdAt)],
);

/** 被封禁的 IP：禁止调用 Agent / 创建任务 */
export const ipBans = pgTable("ip_bans", {
  ip: text("ip").primaryKey(),
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Agent 调用审计日志：IP、输入、工具调用、输出、耗时、用量 */
export const agentApilog = pgTable(
  "agent_apilog",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    requestId: text("request_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    ip: text("ip").notNull(),
    userAgent: text("user_agent"),
    endpoint: text("endpoint").notNull(),
    input: text("input"),
    model: text("model"),
    toolCalls: jsonb("tool_calls").$type<unknown>(),
    output: text("output"),
    plan: jsonb("plan").$type<unknown>(),
    status: text("status").notNull(),
    error: text("error"),
    latencyMs: integer("latency_ms"),
    tokensIn: integer("tokens_in"),
    tokensOut: integer("tokens_out"),
    suspicious: boolean("suspicious").notNull().default(false),
    systemPromptVersion: text("system_prompt_version"),
  },
  (t) => [
    index("agent_apilog_created_idx").on(t.createdAt),
    index("agent_apilog_ip_idx").on(t.ip),
    index("agent_apilog_status_idx").on(t.status),
  ],
);
