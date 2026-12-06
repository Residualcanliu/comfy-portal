"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { isOutOfScope } from "@/lib/scope";
import Spinner from "@/components/Spinner";

type Mode = "generate" | "optimize" | "ask";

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

interface HostStatus {
  worker_online: boolean;
  comfyui_online: boolean;
}

interface WorkflowOption {
  id: string;
  name: string;
  description: string;
}

const MODE_OPTIONS: { value: Mode; label: string }[] = [
  { value: "generate", label: "生成图" },
  { value: "optimize", label: "优化" },
  { value: "ask", label: "提问" },
];

const MODE_LABELS: Record<Mode, string> = {
  generate: "生成图",
  optimize: "优化",
  ask: "提问",
};

function workflowShortName(id: string): string {
  if (id === "sdxl") return "SDXL";
  if (id === "flux") return "FLUX";
  if (id === "sd15") return "SD1.5";
  return id.toUpperCase();
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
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

function PlusIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function SparklesIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
      <path d="M19 15l.7 1.8L21.5 17.5l-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7L19 15z" />
    </svg>
  );
}

function WandIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 4V2M15 16v-2M8 9h2M20 9h2M17.8 11.8l1.4 1.4M17.8 6.2l1.4-1.4M12.2 6.2l-1.4-1.4" />
      <path d="M3 21l9-9" />
    </svg>
  );
}

function QuestionIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9a2.5 2.5 0 115 0c0 1.5-2.5 2-2.5 3.5" />
      <path d="M12 17h.01" />
    </svg>
  );
}

function ArrowUpIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 19V5M5 12l7-7 7 7" />
    </svg>
  );
}

function ChevronDownIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

const SUGGESTIONS: { mode: Mode; icon: React.ReactNode; text: string }[] = [
  {
    mode: "generate",
    icon: <SparklesIcon />,
    text: "帮我生成一只赛博朋克风格的猫，电影感霓虹灯",
  },
  {
    mode: "optimize",
    icon: <WandIcon />,
    text: "帮我优化这段提示词：a cat on a windowsill",
  },
  {
    mode: "ask",
    icon: <QuestionIcon />,
    text: "CFG 应该怎么设置？",
  },
];

function PlanCard({
  plan,
  onConfirm,
  creating,
  hostOffline,
}: {
  plan: PlanView;
  onConfirm: () => void;
  creating: boolean;
  hostOffline?: boolean;
}) {
  const p = plan.params;
  return (
    <div className="mt-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-violet-100 px-2 py-1 font-medium text-violet-700">
          {plan.name}
        </span>
        <span className="text-zinc-500">steps {String(p.steps ?? "—")}</span>
        <span className="text-zinc-500">cfg {String(p.cfg ?? "—")}</span>
        <span className="text-zinc-500">
          {String(p.width ?? "—")} × {String(p.height ?? "—")}
        </span>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-zinc-600">
        {String(p.prompt ?? "")}
      </p>
      {plan.explanation && (
        <p className="mt-1 text-xs text-zinc-500">{plan.explanation}</p>
      )}
      {hostOffline && (
        <p className="mt-2 text-xs text-amber-600">
          主机当前离线，确认后任务会排队，worker 上线后自动执行。
        </p>
      )}
      <button
        onClick={onConfirm}
        disabled={creating}
        className="mt-3 rounded-full bg-zinc-900 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-700 disabled:opacity-40"
      >
        {creating ? "提交中…" : "确认生成"}
      </button>
    </div>
  );
}

export default function AgentChat({
  status,
  workflows = [],
}: {
  status?: HostStatus | null;
  workflows?: WorkflowOption[];
}) {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<Mode>("generate");
  const [workflowId, setWorkflowId] = useState<string | null>(null);
  const [modeOpen, setModeOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [generationKey, setGenerationKey] = useState("");
  const [keyValid, setKeyValid] = useState(false);
  const [keyExpires, setKeyExpires] = useState<string | null>(null);
  const [keyPanelOpen, setKeyPanelOpen] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [keyError, setKeyError] = useState("");
  const [keyChecking, setKeyChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const modeRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const pendingRef = useRef<{
    text: string;
    history: { role: "user" | "assistant"; content: string }[];
    mode: Mode;
    workflowId: string | null;
  } | null>(null);

  const hasMessages = messages.length > 0;
  const selectedWorkflow =
    workflows.find((workflow) => workflow.id === workflowId) ?? null;

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  useEffect(() => {
    function onDown(event: MouseEvent) {
      const target = event.target as Node;
      if (modeOpen && modeRef.current && !modeRef.current.contains(target)) {
        setModeOpen(false);
      }
      if (pickerOpen && pickerRef.current && !pickerRef.current.contains(target)) {
        setPickerOpen(false);
      }
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [modeOpen, pickerOpen]);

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

    if (isOutOfScope(text)) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            "Map1e AI 只处理图像生成、ComfyUI 和视觉创作相关的问题，暂时不能帮你写代码或生成其他文本。",
        },
      ]);
      return;
    }

    const history = messages
      .filter((m) => m.content.trim())
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    setInput("");
    setError("");

    if (mode === "generate" && !keyValid) {
      setMessages((prev) => [
        ...prev,
        { role: "user", content: text },
        {
          role: "assistant",
          content:
            (status && !status.worker_online
              ? "主机当前离线，任务会排队，开机后自动执行。\n\n"
              : "") +
            "请先输入一次性密钥（30 分钟有效，仅可使用一次）。也可以点输入框左边的 + 打开密钥输入。",
        },
      ]);
      pendingRef.current = { text, history, mode, workflowId };
      setKeyPanelOpen(true);
      setKeyError("");
      return;
    }

    pendingRef.current = null;
    await runAgent({
      text,
      history,
      mode,
      workflowId,
      key: keyValid ? generationKey : undefined,
      appendUser: true,
      replaceLast: false,
    });
  }

  async function runAgent(options: {
    text: string;
    history: { role: "user" | "assistant"; content: string }[];
    mode: Mode;
    workflowId: string | null;
    key?: string;
    appendUser: boolean;
    replaceLast: boolean;
  }) {
    const {
      text,
      history,
      mode: runMode,
      workflowId: runWorkflowId,
      key,
    } = options;

    const wantsGeneration = runMode === "generate";
    const offlineNote =
      wantsGeneration && status && !status.worker_online
        ? "主机当前离线，任务会排队，开机后自动执行。\n\n"
        : "";

    if (options.replaceLast) {
      updateLast(() => ({
        role: "assistant",
        content: offlineNote,
        streaming: true,
      }));
    } else if (options.appendUser) {
      setMessages((prev) => [
        ...prev,
        { role: "user", content: text },
        { role: "assistant", content: offlineNote, streaming: true },
      ]);
    } else {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: offlineNote, streaming: true },
      ]);
    }
    setBusy(true);

    try {
      const res = await fetch("/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history,
          mode: runMode,
          workflow_id: runWorkflowId,
          generation_key: key,
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => null);
        const msg =
          (body as { error?: string } | null)?.error ??
          `${res.status} ${res.statusText}`;
        setError(msg);
        if (msg.includes("密钥")) {
          setKeyValid(false);
          setKeyPanelOpen(true);
          pendingRef.current = {
            text,
            history,
            mode: runMode,
            workflowId: runWorkflowId,
          };
        }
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
          if (event && data) {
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
              setError(String(data.message ?? "Agent 出错"));
              updateLast((m) => ({ ...m, error: true }));
            } else if (event === "done") {
              finished = true;
              updateLast((m) => ({ ...m, streaming: false }));
            }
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

  async function validateGenerationKey() {
    const key = keyInput.trim();
    if (!key || keyChecking) return;
    setKeyChecking(true);
    setKeyError("");
    try {
      const res = await fetch("/api/keys/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !(body as { valid?: boolean } | null)?.valid) {
        setKeyError(
          (body as { error?: string } | null)?.error ?? "密钥验证失败",
        );
        return;
      }
      setGenerationKey(key);
      setKeyValid(true);
      setKeyExpires(
        (body as { expires_at?: string } | null)?.expires_at ?? null,
      );
      setKeyPanelOpen(false);
      setKeyInput("");
      setKeyChecking(false);

      const pending = pendingRef.current;
      pendingRef.current = null;
      if (pending) {
        await runAgent({
          text: pending.text,
          history: pending.history,
          mode: pending.mode,
          workflowId: pending.workflowId,
          key,
          appendUser: false,
          replaceLast: true,
        });
      } else {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: "密钥已验证，可以开始描述画面了。" },
        ]);
      }
    } catch (e) {
      setKeyError((e as Error).message);
    } finally {
      setKeyChecking(false);
    }
  }

  function clearKey() {
    setGenerationKey("");
    setKeyValid(false);
    setKeyExpires(null);
    setKeyInput("");
    setKeyError("");
  }

  async function confirmPlan(plan: PlanView) {
    if (creating) return;
    if (!keyValid) {
      setKeyPanelOpen(true);
      setKeyError("请先输入一次性密钥");
      return;
    }
    setCreating(true);
    setError("");
    try {
      const task = await api<{ id: number }>("/api/tasks", {
        method: "POST",
        body: JSON.stringify({
          workflow_id: plan.workflow_id,
          params: plan.params,
          generation_key: generationKey,
        }),
      });
      router.push(`/tasks/${task.id}`);
    } catch (e) {
      const msg = (e as Error).message;
      if (msg.includes("密钥")) {
        setKeyValid(false);
        setKeyPanelOpen(true);
      }
      setError(msg);
      setCreating(false);
    }
  }

  const placeholder =
    mode === "generate"
      ? "描述你想生成的画面…"
      : mode === "optimize"
        ? "粘贴你想优化的提示词…"
        : "问一个关于 ComfyUI 或图像生成的问题…";

  const statusText = !status
    ? ""
    : status.worker_online
      ? status.comfyui_online
        ? "主机在线，可立即生成"
        : "worker 在线，ComfyUI 未就绪，任务会排队"
      : "主机关闭，任务会排队，开机后自动执行";

  return (
    <div id="agent" className="mx-auto w-full max-w-3xl scroll-mt-24 py-8 md:py-14">
      {!hasMessages ? (
        <div className="flex flex-col items-center text-center">
          <div className="flex items-center justify-center gap-4">
            <span className="bg-gradient-to-r from-violet-500 to-blue-500 bg-clip-text text-2xl font-black tracking-tight text-transparent md:text-3xl">
              ComfyPortal
            </span>
            <span className="text-xl font-semibold tracking-tight text-muted md:text-2xl">
              Map1e AI
            </span>
          </div>
          <h1 className="mt-8 text-3xl font-semibold tracking-tight md:text-5xl">
            需要我为你做些什么？
          </h1>
        </div>
      ) : (
        <div className="flex items-center justify-center gap-3">
          <span className="bg-gradient-to-r from-violet-500 to-blue-500 bg-clip-text text-lg font-black text-transparent">
            ComfyPortal
          </span>
          <span className="text-sm font-medium text-muted">Map1e AI</span>
        </div>
      )}

      {hasMessages && (
        <div
          ref={listRef}
          className="mt-8 max-h-[520px] space-y-3 overflow-y-auto px-1"
        >
          {messages.map((m, i) => (
            <div
              key={i}
              className={m.role === "user" ? "flex justify-end" : "flex justify-start"}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm shadow-sm ${
                  m.role === "user"
                    ? "bg-white text-zinc-900"
                    : "bg-white text-zinc-900 ring-1 ring-zinc-200"
                } ${m.error ? "ring-red-300" : ""}`}
              >
                <div className="whitespace-pre-wrap leading-relaxed">
                  {m.content || (m.streaming ? "…" : "")}
                </div>

                {m.toolCalls?.map((tc, j) => (
                  <details
                    key={j}
                    className="mt-2 rounded border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs text-zinc-600"
                  >
                    <summary className="cursor-pointer">工具调用：{tc.name}</summary>
                    <pre className="mt-1 overflow-x-auto whitespace-pre-wrap text-zinc-700">
                      {JSON.stringify(tc.args, null, 2)}
                    </pre>
                    {tc.result !== undefined && (
                      <pre className="mt-1 overflow-x-auto whitespace-pre-wrap text-zinc-700">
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
                    hostOffline={Boolean(status && !status.worker_online)}
                  />
                )}

                {m.streaming && (
                  <div className="mt-1 flex items-center gap-2 text-xs text-zinc-500">
                    <Spinner className="h-3 w-3" />
                    Map1e AI 正在思考
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {error && <p className="mt-3 text-center text-sm text-red-400">{error}</p>}

      {keyPanelOpen && (
        <div className="mt-6 rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_12px_40px_-24px_rgba(0,0,0,0.35)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-zinc-900">
                输入一次性密钥
              </div>
              <div className="mt-1 text-xs text-zinc-500">
                30 分钟有效，仅可使用一次。可以向管理员索取。
              </div>
            </div>
            <button
              type="button"
              onClick={() => setKeyPanelOpen(false)}
              className="text-zinc-400 transition hover:text-zinc-600"
              aria-label="关闭密钥输入"
            >
              ×
            </button>
          </div>
          <div className="mt-3 flex gap-2">
            <input
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  validateGenerationKey();
                }
              }}
              placeholder="cp_..."
              autoComplete="off"
              className="flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={validateGenerationKey}
              disabled={!keyInput.trim() || keyChecking}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-700 disabled:opacity-40"
            >
              {keyChecking ? "验证中…" : "验证"}
            </button>
          </div>
          {keyError && (
            <p className="mt-2 text-xs text-red-500">{keyError}</p>
          )}
        </div>
      )}

      <div
        className={`${hasMessages ? "mt-6" : "mt-8"} flex items-center gap-3 rounded-[28px] border border-zinc-200 bg-white px-4 py-3 shadow-[0_16px_50px_-24px_rgba(0,0,0,0.45)]`}
      >
        <div className="relative shrink-0" ref={pickerRef}>
          <button
            type="button"
            onClick={() => setPickerOpen((open) => !open)}
            className="text-zinc-400 transition hover:text-zinc-600"
            aria-label="选择工作流"
          >
            <PlusIcon />
          </button>
          {pickerOpen && (
            <div className="absolute bottom-full left-0 z-20 mb-2 w-72 rounded-2xl border border-zinc-200 bg-white p-2 shadow-xl">
              <div className="px-2 py-1 text-xs text-zinc-400">选择工作流</div>
              {workflows.length === 0 ? (
                <div className="px-2 py-2 text-xs text-zinc-400">加载中…</div>
              ) : (
                workflows.map((workflow) => (
                  <button
                    key={workflow.id}
                    type="button"
                    onClick={() => {
                      setWorkflowId(workflow.id);
                      setPickerOpen(false);
                    }}
                    className="flex w-full items-start justify-between gap-2 rounded-xl px-2 py-2 text-left transition hover:bg-zinc-100"
                  >
                    <span>
                      <span className="block text-sm font-medium text-zinc-900">
                        {workflow.name}
                      </span>
                      <span className="block text-xs text-zinc-500">
                        {workflow.description}
                      </span>
                    </span>
                    {workflowId === workflow.id && (
                      <span className="mt-0.5 text-violet-600">
                        <CheckIcon />
                      </span>
                    )}
                  </button>
                ))
              )}
              <div className="my-1 border-t border-zinc-200" />
              <button
                type="button"
                onClick={() => {
                  setPickerOpen(false);
                  setKeyPanelOpen(true);
                }}
                className="flex w-full items-center justify-between rounded-xl px-2 py-2 text-left text-sm text-zinc-600 transition hover:bg-zinc-100"
              >
                <span>输入一次性密钥</span>
                {keyValid && (
                  <span className="text-xs text-emerald-600">已验证</span>
                )}
              </button>
            </div>
          )}
        </div>

        {selectedWorkflow && (
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-violet-100 px-2.5 py-1 text-xs font-medium text-violet-700">
            {workflowShortName(selectedWorkflow.id)}
            <button
              type="button"
              onClick={() => setWorkflowId(null)}
              className="text-violet-500 transition hover:text-violet-700"
              aria-label="清除工作流"
            >
              ×
            </button>
          </span>
        )}

        {keyValid && (
          <span
            title={
              keyExpires
                ? `有效至 ${new Date(keyExpires).toLocaleString("zh-CN")}`
                : undefined
            }
            className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-700"
          >
            密钥 ✓
            <button
              type="button"
              onClick={clearKey}
              className="text-emerald-600 transition hover:text-emerald-800"
              aria-label="清除密钥"
            >
              ×
            </button>
          </span>
        )}

        <textarea
          ref={inputRef}
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              sendMessage();
            }
          }}
          maxLength={300}
          placeholder={placeholder}
          className="min-h-[24px] flex-1 resize-none bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
        />

        <div className="relative shrink-0" ref={modeRef}>
          <button
            type="button"
            onClick={() => setModeOpen((open) => !open)}
            className="flex items-center gap-1 rounded-full bg-zinc-100 px-3 py-1.5 text-sm text-zinc-600 transition hover:bg-zinc-200"
          >
            {MODE_LABELS[mode]}
            <ChevronDownIcon className="text-zinc-400" />
          </button>
          {modeOpen && (
            <div className="absolute bottom-full right-0 z-20 mb-2 w-32 overflow-hidden rounded-xl border border-zinc-200 bg-white p-1 shadow-xl">
              {MODE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setMode(option.value);
                    setModeOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm ${
                    mode === option.value
                      ? "bg-zinc-100 font-medium text-zinc-900"
                      : "text-zinc-600 hover:bg-zinc-50"
                  }`}
                >
                  {option.label}
                  {mode === option.value && <CheckIcon />}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          onClick={sendMessage}
          disabled={busy || !input.trim()}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white transition hover:bg-zinc-700 disabled:opacity-40"
          aria-label="发送"
        >
          {busy ? <Spinner className="h-4 w-4" /> : <ArrowUpIcon />}
        </button>
      </div>

      {!hasMessages && (
        <div className="mt-6 space-y-1">
          {SUGGESTIONS.map((s) => (
            <button
              key={s.text}
              type="button"
              onClick={() => {
                setMode(s.mode);
                setInput(s.text);
                inputRef.current?.focus();
              }}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-muted transition hover:bg-white/5 hover:text-fg"
            >
              <span className="shrink-0 text-accent">{s.icon}</span>
              <span>{s.text}</span>
            </button>
          ))}
        </div>
      )}

      {status && (
        <div className="mt-5 flex items-center justify-center gap-2 text-xs text-muted">
          <span
            className={`h-2 w-2 rounded-full ${
              status.worker_online && status.comfyui_online
                ? "bg-emerald-400"
                : "bg-amber-400"
            }`}
          />
          <span>{statusText}</span>
        </div>
      )}
    </div>
  );
}
