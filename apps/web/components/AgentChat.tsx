"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import Spinner from "@/components/Spinner";

interface ToolCallView {
  name: string;
  args?: unknown;
  result?: unknown;
}

interface PlanView {
  workflow_id: string;
  name: string;
  description: string;
  params: Record<string, unknown>;
  explanation?: string;
}

interface ChatItem {
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
  error?: boolean;
  toolCalls?: ToolCallView[];
  plan?: PlanView | null;
}

function parseFrame(frame: string): { event: string; data: Record<string, unknown> | null } {
  let event = "";
  let dataStr = "";
  for (const line of frame.split("\n")) {
    if (line.startsWith("event: ")) event = line.slice(7).trim();
    else if (line.startsWith("data: ")) dataStr += line.slice(6);
  }
  if (!event || !dataStr) return { event: "", data: null };
  try {
    return { event, data: JSON.parse(dataStr) };
  } catch {
    return { event: "", data: null };
  }
}

function PlanCard({
  plan,
  onConfirm,
  creating,
}: {
  plan: PlanView;
  onConfirm: () => void;
  creating: boolean;
}) {
  const p = plan.params;
  return (
    <div className="mt-3 rounded-lg border border-line bg-surface p-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-violet-500/15 px-2 py-1 font-medium text-violet-400">
          {plan.name}
        </span>
        <span className="text-muted">steps {String(p.steps ?? "—")}</span>
        <span className="text-muted">cfg {String(p.cfg ?? "—")}</span>
        <span className="text-muted">
          {String(p.width ?? "—")} × {String(p.height ?? "—")}
        </span>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        {String(p.prompt ?? "")}
      </p>
      {plan.explanation && (
        <p className="mt-1 text-xs text-muted">{plan.explanation}</p>
      )}
      <button
        onClick={onConfirm}
        disabled={creating}
        className="mt-3 rounded-full bg-gradient-to-r from-violet-500 to-blue-500 px-4 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
      >
        {creating ? "提交中…" : "确认生成"}
      </button>
    </div>
  );
}

export default function AgentChat() {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  function updateLast(fn: (item: ChatItem) => ChatItem) {
    setMessages((prev) => {
      if (!prev.length) return prev;
      const next = [...prev];
      next[next.length - 1] = fn(next[next.length - 1]);
      return next;
    });
  }

  async function sendMessage() {
    const text = input.trim();
    if (!text || busy) return;

    setInput("");
    setError("");

    const history = messages
      .filter((m) => m.content.trim())
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [
      ...prev,
      { role: "user", content: text },
      { role: "assistant", content: "", streaming: true },
    ]);
    setBusy(true);

    try {
      const res = await fetch("/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => null);
        const msg =
          (body as { error?: string } | null)?.error ??
          `${res.status} ${res.statusText}`;
        setError(msg);
        updateLast((m) => ({
          ...m,
          streaming: false,
          error: true,
          content: m.content || msg,
        }));
        return;
      }

      if (!res.body) throw new Error("没有收到流式响应");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false;

      while (!finished) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let boundary = buffer.indexOf("\n\n");
        while (boundary >= 0) {
          const frame = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const { event, data } = parseFrame(frame);
          if (!event || !data) {
            boundary = buffer.indexOf("\n\n");
            continue;
          }

          if (event === "text") {
            const delta = String(data.delta ?? "");
            updateLast((m) => ({ ...m, content: m.content + delta }));
          } else if (event === "tool_call") {
            updateLast((m) => ({
              ...m,
              toolCalls: [
                ...(m.toolCalls ?? []),
                { name: String(data.name ?? "tool"), args: data.args },
              ],
            }));
          } else if (event === "tool_result") {
            updateLast((m) => {
              const calls = [...(m.toolCalls ?? [])];
              const index = calls.findLastIndex(
                (c) => c.name === String(data.name ?? ""),
              );
              if (index >= 0) {
                calls[index] = { ...calls[index], result: data.result };
              }
              return { ...m, toolCalls: calls };
            });
          } else if (event === "plan") {
            updateLast((m) => ({ ...m, plan: data as unknown as PlanView }));
          } else if (event === "error") {
            const msg = String(data.message ?? "Agent 出错");
            setError(msg);
            updateLast((m) => ({ ...m, error: true }));
          } else if (event === "done") {
            finished = true;
            updateLast((m) => ({ ...m, streaming: false }));
          }

          boundary = buffer.indexOf("\n\n");
        }
      }
    } catch (e) {
      const msg = (e as Error).message;
      setError(msg);
      updateLast((m) => ({
        ...m,
        streaming: false,
        error: true,
        content: m.content || "请求失败，请稍后重试。",
      }));
    } finally {
      setBusy(false);
      updateLast((m) => ({ ...m, streaming: false }));
    }
  }

  async function confirmPlan(plan: PlanView) {
    if (creating) return;
    setCreating(true);
    setError("");
    try {
      const task = await api<{ id: number }>("/api/tasks", {
        method: "POST",
        body: JSON.stringify({
          workflow_id: plan.workflow_id,
          params: plan.params,
        }),
      });
      router.push(`/tasks/${task.id}`);
    } catch (e) {
      setError((e as Error).message);
      setCreating(false);
    }
  }

  return (
    <div
      id="agent"
      className="mt-8 max-w-3xl scroll-mt-24 rounded-2xl border border-line bg-surface p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold">和 Map1e 说你想生成什么</h2>
        <span className="text-xs text-muted">Map1e AI</span>
      </div>

      <div
        ref={listRef}
        className="mt-3 max-h-[520px] space-y-3 overflow-y-auto pr-1"
      >
        {messages.length === 0 && (
          <p className="text-sm leading-relaxed text-muted">
            例如：帮我生成一只赛博朋克风格的猫，电影感霓虹灯。
            <br />
            也可以：帮我优化这段提示词：a cat on a windowsill。
            <br />
            只有输入包含「生成」才会创建出图任务；其他问题只会回答或优化提示词。
          </p>
        )}
        {messages.map((m, i) => (
          <div
            key={i}
            className={m.role === "user" ? "flex justify-end" : "flex justify-start"}
          >
            <div
              className={`max-w-[92%] rounded-xl px-3 py-2 text-sm ${
                m.role === "user"
                  ? "bg-violet-500/15 text-fg"
                  : "border border-line bg-bg/60 text-fg"
              } ${m.error ? "border-red-500/40" : ""}`}
            >
              <div className="whitespace-pre-wrap leading-relaxed">
                {m.content || (m.streaming ? "…" : "")}
              </div>

              {m.toolCalls?.map((tc, j) => (
                <details
                  key={j}
                  className="mt-2 rounded border border-line bg-surface px-2 py-1 text-xs text-muted"
                >
                  <summary className="cursor-pointer">工具调用：{tc.name}</summary>
                  <pre className="mt-1 overflow-x-auto whitespace-pre-wrap">
                    {JSON.stringify(tc.args, null, 2)}
                  </pre>
                  {tc.result !== undefined && (
                    <pre className="mt-1 overflow-x-auto whitespace-pre-wrap">
                      {JSON.stringify(tc.result, null, 2).slice(0, 2000)}
                    </pre>
                  )}
                </details>
              ))}

              {m.plan && (
                <PlanCard
                  plan={m.plan}
                  onConfirm={() => confirmPlan(m.plan as PlanView)}
                  creating={creating}
                />
              )}

              {m.streaming && (
                <div className="mt-1 flex items-center gap-2 text-xs text-muted">
                  <Spinner className="h-3 w-3" />
                  Map1e 正在思考
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

      <div className="mt-3 flex gap-2">
        <textarea
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              sendMessage();
            }
          }}
          maxLength={800}
          placeholder="描述画面，或让我优化提示词…（包含「生成」才会出图；Enter 发送）"
          className="flex-1 resize-none rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg placeholder:text-muted"
        />
        <button
          onClick={sendMessage}
          disabled={busy || !input.trim()}
          className="rounded-lg bg-gradient-to-r from-violet-500 to-blue-500 px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {busy ? "…" : "发送"}
        </button>
      </div>
      <div className="mt-1 flex items-center justify-between text-xs text-muted">
        <span>只有包含「生成」才会创建任务；其他请求只回答或优化提示词。</span>
        <span>{input.length}/800</span>
      </div>
    </div>
  );
}
