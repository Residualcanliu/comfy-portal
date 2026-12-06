CREATE TABLE "agent_apilog" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"request_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip" text NOT NULL,
	"user_agent" text,
	"endpoint" text NOT NULL,
	"input" text,
	"model" text,
	"tool_calls" jsonb,
	"output" text,
	"plan" jsonb,
	"status" text NOT NULL,
	"error" text,
	"latency_ms" integer,
	"tokens_in" integer,
	"tokens_out" integer,
	"suspicious" boolean DEFAULT false NOT NULL,
	"system_prompt_version" text
);
--> statement-breakpoint
CREATE TABLE "agent_usage" (
	"ip" text NOT NULL,
	"day" date NOT NULL,
	"kind" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "agent_usage_ip_day_kind_pk" PRIMARY KEY("ip","day","kind")
);
--> statement-breakpoint
CREATE INDEX "agent_apilog_created_idx" ON "agent_apilog" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "agent_apilog_ip_idx" ON "agent_apilog" USING btree ("ip");--> statement-breakpoint
CREATE INDEX "agent_apilog_status_idx" ON "agent_apilog" USING btree ("status");