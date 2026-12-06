"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import Spinner from "@/components/Spinner";

interface Plan {
  workflow_id: string;
  name: string;
  description: string;
  params: Record<string, unknown>;
  explanation?: string;
}

interface AgentResponse {
  plan: Plan;
  host_online: boolean;
  comfyui_online: boolean;
  message: string;
}

export default function AgentPanel() {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AgentResponse | null>(null);

  async function plan() {
    if (!input.trim() || loading) return;
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await api<AgentResponse>("/api/agent", {
        method: "POST",
        body: JSON.stringify({ input }),
      });
      setResult(res);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function confirm() {
    if (!result || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const task = await api<{ id: number }>("/api/tasks", {
        method: "POST",
        body: JSON.stringify({
          workflow_id: result.plan.workflow_id,
          params: result.plan.params,
        }),
      });
      router.push(`/tasks/${task.id}`);
    } catch (e) {
      setError((e as Error).message);
      setSubmitting(false);
    }
  }

  const params = result?.plan.params ?? {};

  return (
    <div
      id="agent"
      className="mt-8 max-w-3xl scroll-mt-24 rounded-2xl border border-line bg-surface p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold">用一句话描述你想生成的画面</h2>
        <span className="text-xs text-muted">DeepSeek 解析</span>
      </div>

      <textarea
        rows={3}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder="例如：一只戴着宇航员头盔的橘猫，赛博朋克城市夜景，电影感光线"
        className="mt-3 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg placeholder:text-muted"
      />

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          onClick={plan}
          disabled={loading || !input.trim()}
          className="rounded-full bg-gradient-to-r from-violet-500 to-blue-500 px-5 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {loading ? "解析中…" : "解析需求"}
        </button>
        {loading && <Spinner className="h-4 w-4 text-accent" />}
        {error && <span className="text-sm text-red-400">{error}</span>}
      </div>

      {result && (
        <div className="mt-4 rounded-xl border border-line bg-bg/60 p-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-full bg-violet-500/15 px-2.5 py-1 text-xs font-medium text-violet-400">
              {result.plan.name}
            </span>
            <span
              className={`rounded-full px-2.5 py-1 text-xs ${
                result.host_online
                  ? "bg-emerald-500/15 text-emerald-400"
                  : "bg-amber-500/15 text-amber-400"
              }`}
            >
              {result.host_online ? "主机在线" : "主机离线 · 排队"}
            </span>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-fg">
            <span className="text-muted">Prompt：</span>
            {String(params.prompt ?? "")}
          </p>

          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            <span>steps {String(params.steps ?? "—")}</span>
            <span>cfg {String(params.cfg ?? "—")}</span>
            <span>
              {String(params.width ?? "—")} × {String(params.height ?? "—")}
            </span>
          </div>

          {result.plan.explanation && (
            <p className="mt-2 text-xs text-muted">{result.plan.explanation}</p>
          )}
          <p className="mt-2 text-xs text-muted">{result.message}</p>

          <button
            onClick={confirm}
            disabled={submitting}
            className="mt-4 rounded-full bg-gradient-to-r from-violet-500 to-blue-500 px-5 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? "提交中…" : "确认生成"}
          </button>
        </div>
      )}
    </div>
  );
}
