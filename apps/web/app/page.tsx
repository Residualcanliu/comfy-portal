"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import AgentChat from "@/components/AgentChat";
import Spinner from "@/components/Spinner";
import { DailyChart, ModelTimeChart } from "@/components/StatsCharts";

interface WorkflowSummary {
  id: string;
  name: string;
  description: string;
}

interface GalleryItem {
  id: number;
  url: string;
  width: number;
  height: number;
}

interface Stats {
  totals: {
    tasks: number;
    success: number;
    failed: number;
    cancelled: number;
    artifacts: number;
  };
  success_rate: number | null;
  avg_duration_seconds: number | null;
  daily: { day: string; success: number; failed: number }[];
}

interface Status {
  worker_online: boolean;
  comfyui_online: boolean;
  queue_length: number;
  running_count: number;
}

export default function Home() {
  const [workflows, setWorkflows] = useState<WorkflowSummary[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [workflowsLoading, setWorkflowsLoading] = useState(true);
  const [galleryLoading, setGalleryLoading] = useState(true);

  useEffect(() => {
    api<WorkflowSummary[]>("/api/workflows")
      .then(setWorkflows)
      .catch(console.error)
      .finally(() => setWorkflowsLoading(false));
    api<GalleryItem[]>("/api/gallery")
      .then(setGallery)
      .catch(console.error)
      .finally(() => setGalleryLoading(false));
    api<Status>("/api/status").then(setStatus).catch(console.error);
  }, []);

  // 统计每 5 秒刷新一次
  useEffect(() => {
    const load = () => {
      api<Stats>("/api/stats").then(setStats).catch(console.error);
    };
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="space-y-16">
      {/* Agent landing */}
      <section className="animate-fade-up">
        <AgentChat status={status} workflows={workflows} />
      </section>

      {/* 工作流 */}
      <section id="workflows" className="animate-fade-up scroll-mt-20">
        <h2 className="mb-5 text-sm font-semibold uppercase tracking-wider text-muted">
          工作流 · 选一个开始
        </h2>
        {workflowsLoading ? (
          <div className="flex items-center gap-3 py-10 text-accent">
            <Spinner className="h-5 w-5" />
            <span className="text-sm text-muted">正在加载工作流…</span>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {workflows.map((w) => (
              <a
                key={w.id}
                href={`/create/${w.id}`}
                className="group card-shine rounded-xl border border-line bg-surface p-4 transition duration-200 hover:-translate-y-0.5 hover:border-accent"
              >
                <div className="font-bold">{w.name}</div>
                <div className="mt-1 text-xs text-muted">{w.description}</div>
                <div className="mt-3 text-sm font-semibold text-accent opacity-0 transition group-hover:opacity-100">
                  手动调参 →
                </div>
              </a>
            ))}
          </div>
        )}
      </section>

      {/* 画廊 */}
      <section id="gallery" className="animate-fade-up scroll-mt-20">
        <div className="mb-5 flex items-baseline justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">画廊</h2>
          <span className="text-sm text-muted">{gallery.length} 张作品</span>
        </div>
        {galleryLoading ? (
          <div className="flex items-center gap-3 py-10 text-accent">
            <Spinner className="h-5 w-5" />
            <span className="text-sm text-muted">正在加载画廊…</span>
          </div>
        ) : gallery.length === 0 ? (
          <p className="text-sm text-muted">暂无作品，在上面描述一句想生成的画面吧</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {gallery.map((g) => (
              <div
                key={g.id}
                className="group relative aspect-square overflow-hidden rounded-lg border border-line"
              >
                <a href={g.url} target="_blank" rel="noreferrer" className="block h-full w-full">
                  <img
                    src={g.url}
                    alt={`作品 ${g.id}`}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  <div className="pointer-events-none absolute inset-0 flex items-end bg-gradient-to-t from-black/60 via-transparent to-transparent p-3 opacity-0 transition duration-300 group-hover:opacity-100">
                    <span className="text-xs text-white">
                      {g.width} × {g.height}
                    </span>
                  </div>
                </a>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 实时数据 */}
      <section id="tech" className="animate-fade-up scroll-mt-20">
        <div className="mb-5 flex items-baseline justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted">
            实时数据
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
          </h2>
          <a
            href="https://github.com/Residualcanliu/comfy-portal"
            target="_blank"
            rel="noreferrer"
            className="text-sm text-accent hover:underline"
          >
            查看源码 ↗
          </a>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { n: stats?.totals.tasks ?? "—", label: "累计任务" },
            { n: stats?.totals.artifacts ?? "—", label: "生成作品" },
            {
              n:
                stats?.success_rate != null
                  ? `${Math.round(stats.success_rate * 100)}%`
                  : "—",
              label: "成功率",
            },
            {
              n:
                stats?.avg_duration_seconds != null
                  ? `${stats.avg_duration_seconds}s`
                  : "—",
              label: "平均出图",
            },
          ].map((s) => (
            <div
              key={s.label}
              className="rounded-xl border border-line bg-surface p-4 text-center"
            >
              <div className="text-2xl font-black">{s.n}</div>
              <div className="mt-1 text-xs text-muted">{s.label}</div>
            </div>
          ))}
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-line bg-surface p-5">
            <h3 className="font-bold">每日任务</h3>
            <div className="mt-4">
              <DailyChart data={stats?.daily ?? []} />
            </div>
          </div>
          <div className="rounded-xl border border-line bg-surface p-5">
            <h3 className="font-bold">实测出图耗时</h3>
            <div className="mt-4">
              <ModelTimeChart />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
