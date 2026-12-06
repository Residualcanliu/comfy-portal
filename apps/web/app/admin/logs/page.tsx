"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

interface BanRow {
  ip: string;
  reason: string | null;
  createdAt: string;
}

interface LogRow {
  id: number;
  requestId: string;
  createdAt: string;
  ip: string;
  userAgent: string | null;
  endpoint: string;
  input: string | null;
  model: string | null;
  toolCalls: unknown;
  output: string | null;
  plan: unknown;
  status: string;
  error: string | null;
  latencyMs: number | null;
  tokensIn: number | null;
  tokensOut: number | null;
  suspicious: boolean;
  systemPromptVersion: string | null;
}

const STATUS_CLS: Record<string, string> = {
  ok: "bg-emerald-500/15 text-emerald-400",
  error: "bg-red-500/15 text-red-400",
  rate_limited: "bg-amber-500/15 text-amber-400",
  rejected: "bg-zinc-500/15 text-zinc-400",
};

const LIMIT = 50;

function maskIp(ip: string): string {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(ip)) {
    const parts = ip.split(".");
    return `${parts[0]}.${parts[1]}.*.*`;
  }
  return ip;
}

function JsonBlock({ value }: { value: unknown }) {
  if (value == null) return null;
  return (
    <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded bg-bg px-2 py-1 text-xs text-muted">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

export default function LogsPage() {
  const [rows, setRows] = useState<LogRow[]>([]);
  const [bans, setBans] = useState<BanRow[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [ipInput, setIpInput] = useState("");
  const [statusInput, setStatusInput] = useState("");
  const [applied, setApplied] = useState({ ip: "", status: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        limit: String(LIMIT),
        offset: String(offset),
      });
      if (applied.ip) params.set("ip", applied.ip);
      if (applied.status) params.set("status", applied.status);
      const res = await fetch(`/api/admin/logs?${params}`);
      if (res.status === 401) {
        window.location.href = "/admin/login";
        return;
      }
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      const data = await res.json();
      setRows(data.rows ?? []);
      setTotal(data.total ?? 0);

      const banRes = await fetch("/api/admin/bans");
      if (banRes.status === 401) {
        window.location.href = "/admin/login";
        return;
      }
      if (banRes.ok) setBans(await banRes.json());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [offset, applied]);

  useEffect(() => {
    load();
  }, [load]);

  function applyFilters() {
    setOffset(0);
    setApplied({ ip: ipInput.trim(), status: statusInput });
  }

  async function ban(ip: string) {
    const reason = window.prompt(`封禁 ${ip} 的原因（可选）`, "手动封禁");
    if (reason === null) return;
    const res = await fetch("/api/admin/bans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ip, reason }),
    });
    if (!res.ok) {
      alert("封禁失败");
      return;
    }
    await load();
  }

  async function unban(ip: string) {
    const res = await fetch(`/api/admin/bans?ip=${encodeURIComponent(ip)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      alert("解除失败");
      return;
    }
    await load();
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    window.location.href = "/admin/login";
  }

  const bannedSet = new Set(bans.map((b) => b.ip));

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <Link href="/" className="text-sm text-muted hover:text-fg">
            ← 返回主页
          </Link>
          <h1 className="mt-2 text-2xl font-black tracking-tight">Agent 日志</h1>
        </div>
        <div className="flex items-center gap-3 text-sm text-muted">
          <span>
            共 {total} 条 · 封禁 {bans.length} 个 IP
          </span>
          <Link
            href="/admin/gallery"
            className="rounded-full border border-line px-3 py-1.5 text-muted hover:text-fg"
          >
            画廊管理
          </Link>
          <button
            onClick={logout}
            className="rounded-full border border-line px-3 py-1.5 text-muted hover:text-fg"
          >
            退出登录
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-2">
        <label className="text-sm">
          <span className="mb-1 block text-muted">IP</span>
          <input
            value={ipInput}
            onChange={(e) => setIpInput(e.target.value)}
            placeholder="完整 IP"
            className="rounded border border-line bg-surface px-3 py-1.5 text-sm text-fg placeholder:text-muted"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-muted">状态</span>
          <select
            value={statusInput}
            onChange={(e) => setStatusInput(e.target.value)}
            className="rounded border border-line bg-surface px-3 py-1.5 text-sm text-fg"
          >
            <option value="">全部</option>
            <option value="ok">ok</option>
            <option value="error">error</option>
            <option value="rate_limited">rate_limited</option>
            <option value="rejected">rejected</option>
          </select>
        </label>
        <button
          onClick={applyFilters}
          className="rounded-full bg-gradient-to-r from-violet-500 to-blue-500 px-4 py-1.5 text-sm font-semibold text-white"
        >
          查询
        </button>
      </div>

      {error && <p className="mb-3 text-sm text-red-400">{error}</p>}
      {loading ? (
        <p className="text-sm text-muted">加载中…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted">暂无日志。</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-surface text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-3 py-2">时间</th>
                <th className="px-3 py-2">IP</th>
                <th className="px-3 py-2">入口</th>
                <th className="px-3 py-2">状态</th>
                <th className="px-3 py-2">耗时</th>
                <th className="px-3 py-2">tokens</th>
                <th className="px-3 py-2">内容</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-line align-top">
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted">
                    {new Date(row.createdAt).toLocaleString("zh-CN")}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">
                    <span title={row.ip}>{maskIp(row.ip)}</span>
                    {row.suspicious && (
                      <span className="ml-1 rounded bg-amber-500/15 px-1 text-amber-400">
                        suspicious
                      </span>
                    )}
                    <div className="mt-1">
                      {bannedSet.has(row.ip) ? (
                        <button
                          onClick={() => unban(row.ip)}
                          className="text-xs text-red-400 hover:underline"
                        >
                          解除封禁
                        </button>
                      ) : (
                        <button
                          onClick={() => ban(row.ip)}
                          className="text-xs text-muted hover:text-red-400"
                        >
                          封禁此 IP
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted">
                    {row.endpoint}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs ${
                        STATUS_CLS[row.status] ?? "bg-zinc-500/15 text-zinc-400"
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted">
                    {row.latencyMs != null ? `${row.latencyMs}ms` : "—"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted">
                    {row.tokensIn ?? "—"} / {row.tokensOut ?? "—"}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    <details>
                      <summary className="cursor-pointer text-muted">
                        {(row.input ?? "").slice(0, 80) || "（无输入）"}
                      </summary>
                      <div className="mt-2 space-y-2">
                        <div>
                          <div className="text-muted">输入</div>
                          <div className="whitespace-pre-wrap break-all">
                            {row.input ?? "—"}
                          </div>
                        </div>
                        {row.toolCalls != null && (
                          <div>
                            <div className="text-muted">工具调用</div>
                            <JsonBlock value={row.toolCalls} />
                          </div>
                        )}
                        {row.plan != null && (
                          <div>
                            <div className="text-muted">生成方案</div>
                            <JsonBlock value={row.plan} />
                          </div>
                        )}
                        <div>
                          <div className="text-muted">回答</div>
                          <div className="whitespace-pre-wrap break-all">
                            {row.output ?? "—"}
                          </div>
                        </div>
                        {row.error && (
                          <div>
                            <div className="text-muted">错误</div>
                            <div className="whitespace-pre-wrap break-all text-red-400">
                              {row.error}
                            </div>
                          </div>
                        )}
                        <div className="text-muted">
                          request_id: {row.requestId}
                          {row.systemPromptVersion
                            ? ` · prompt ${row.systemPromptVersion}`
                            : ""}
                        </div>
                      </div>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-4 flex items-center justify-between text-sm">
        <button
          onClick={() => setOffset(Math.max(0, offset - LIMIT))}
          disabled={offset === 0}
          className="rounded-full border border-line px-3 py-1.5 text-muted disabled:opacity-40"
        >
          上一页
        </button>
        <span className="text-muted">
          {offset + 1}–{Math.min(offset + LIMIT, total)} / {total}
        </span>
        <button
          onClick={() => setOffset(offset + LIMIT)}
          disabled={offset + LIMIT >= total}
          className="rounded-full border border-line px-3 py-1.5 text-muted disabled:opacity-40"
        >
          下一页
        </button>
      </div>
    </div>
  );
}
