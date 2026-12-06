"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";
import Spinner from "@/components/Spinner";

interface Artifact {
  id: number;
  url: string;
  width: number;
  height: number;
}

interface Task {
  id: number;
  status: string;
  progress: number;
  current_node: string | null;
  error: string | null;
  artifacts: Artifact[];
}

const STATUS_META: Record<string, { label: string; cls: string }> = {
  queued: { label: "排队中", cls: "bg-amber-500/15 text-amber-400" },
  running: { label: "生成中", cls: "bg-blue-500/15 text-blue-400" },
  success: { label: "已完成", cls: "bg-emerald-500/15 text-emerald-400" },
  failed: { label: "失败", cls: "bg-red-500/15 text-red-400" },
  cancelled: { label: "已取消", cls: "bg-zinc-500/15 text-zinc-400" },
};

async function downloadImage(url: string, id: number) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const ext = (url.split(".").pop() ?? "jpg").split("?")[0];
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = `comfyportal-${id}.${ext}`;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 2000);
  } catch {
    window.open(url, "_blank", "noopener");
  }
}

export default function TaskPage() {
  const { id } = useParams<{ id: string }>();
  const [task, setTask] = useState<Task | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;

    async function poll() {
      try {
        const data = await api<Task>(`/api/tasks/${id}`);
        if (stopped) return;
        setTask(data);
        if (data.status === "queued" || data.status === "running") {
          timer = setTimeout(poll, 1500);
        }
      } catch (e) {
        if (!stopped) setError((e as Error).message);
      }
    }

    poll();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [id]);

  const meta = task
    ? (STATUS_META[task.status] ?? {
        label: task.status,
        cls: "bg-zinc-500/15 text-zinc-400",
      })
    : null;

  return (
    <div>
      <Link
        href="/"
        className="mb-5 inline-flex items-center gap-1.5 text-sm text-muted transition hover:text-fg"
      >
        ← 返回主页
      </Link>

      <div className="mx-auto max-w-3xl">
        <h1 className="text-2xl font-black tracking-tight">任务 #{id}</h1>

        {error && <p className="mt-4 text-sm text-red-400">{error}</p>}

        {!task ? (
          <div className="mt-10 flex items-center gap-3 text-accent">
            <Spinner className="h-5 w-5" />
            <span className="text-sm text-muted">正在加载任务…</span>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${meta!.cls}`}>
                {meta!.label}
              </span>
              {(task.status === "queued" || task.status === "running") && (
                <Spinner className="h-4 w-4 text-accent" />
              )}
              {task.current_node && (
                <span className="text-xs text-muted">节点 {task.current_node}</span>
              )}
            </div>

            {(task.status === "queued" || task.status === "running") && (
              <div>
                <div className="mb-1.5 flex items-center justify-between text-sm">
                  <span className="text-muted">生成进度</span>
                  <span className="font-mono text-fg">{Math.min(task.progress, 100)}%</span>
                </div>
                <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-surface-hover">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-500 via-purple-500 to-blue-500 transition-all duration-300"
                    style={{ width: `${Math.min(task.progress, 100)}%` }}
                  />
                  <div className="bar-shimmer" />
                </div>
              </div>
            )}

            {task.status === "failed" && task.error && (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">
                {task.error}
              </p>
            )}

            {task.artifacts.length > 0 && (
              <div className="grid gap-4 md:grid-cols-2">
                {task.artifacts.map((a) => (
                  <div
                    key={a.id}
                    className="overflow-hidden rounded-xl border border-line bg-surface/60 p-2"
                  >
                    <img
                      src={a.url}
                      alt={`生成结果 ${a.id}`}
                      className="mx-auto max-h-[480px] w-auto rounded-lg object-contain"
                    />
                    <div className="mt-2 flex justify-end">
                      <button
                        onClick={() => downloadImage(a.url, a.id)}
                        className="rounded-full border border-line px-3 py-1 text-xs transition hover:border-accent hover:text-accent"
                      >
                        下载图片
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
