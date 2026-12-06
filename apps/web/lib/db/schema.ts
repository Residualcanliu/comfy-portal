import {
  bigint,
  bigserial,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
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
    taskId: bigint("task_id", { mode: "number" })
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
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
