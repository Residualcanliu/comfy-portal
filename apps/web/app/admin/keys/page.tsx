"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

interface KeyRow {
  id: number;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
  createdBy: string | null;
  note: string | null;
  status: "unused" | "used" | "expired";
}

interface LockedIp {
  ip: string;
  failures: number;
  lastAttempt: string;
}

interface NewKey {
  key: string;
  id: number;
  expires_at: string;
  ttl_minutes: number;
}

const STATUS_META: Record<string, { label: string; cls: string }> = {
  unused: { label: "未使用", cls: "bg-emerald-500/15 text-emerald-400" },
  used: { label: "已使用", cls: "bg-zinc-500/15 text-zinc-400" },
  expired: { label: "已过期", cls: "bg-amber-500/15 text-amber-400" },
};

export default function AdminKeys() {
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [locked, setLocked] = useState<LockedIp[]>([]);
  const [newKey, setNewKey] = useState<NewKey | null>(null);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/keys");
      if (res.status === 401) {
        window.location.href = "/admin/login";
        return;
      }
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      const data = await res.json();
      setKeys(data.keys ?? []);
      setLocked(data.locked_ips ?? []);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function generate() {
    if (generating) return;
    setGenerating(true);
    setError("");
    setCopied(false);
    try {
      const res = await fetch("/api/admin/keys", { method: "POST" });
      if (res.status === 401) {
        window.location.href = "/admin/login";
        return;
      }
      if (!res.ok) throw new Error("生成失败");
      setNewKey(await res.json());
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGenerating(false);
    }
  }

  async function copyKey() {
    if (!newKey) return;
    try {
      await navigator.clipboard.writeText(newKey.key);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("复制失败，请手动选择复制");
    }
  }

  async function revoke(id: number) {
    if (!confirm("确定撤销这个未使用的密钥吗？")) return;
    const res = await fetch(`/api/admin/keys?id=${id}`, { method: "DELETE" });
    if (!res.ok) {
      setError("撤销失败");
      return;
    }
    await load();
  }

  async function unlock(ip: string) {
    const res = await fetch(
      `/api/admin/key-attempts?ip=${encodeURIComponent(ip)}`,
      { method: "DELETE" },
    );
    if (!res.ok) {
      setError("解禁失败");
      return;
    }
    await load();
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    window.location.href = "/admin/login";
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin" className="text-sm text-muted hover:text-fg">
            ← 后台
          </Link>
          <h1 className="mt-2 text-2xl font-black tracking-tight">密钥管理</h1>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Link
            href="/admin/logs"
            className="rounded-full border border-line px-3 py-1.5 text-muted hover:text-fg"
          >
            Agent 日志
          </Link>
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

      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold">一次性生成密钥</h2>
            <p className="mt-1 text-xs text-muted">
              30 分钟有效、只能使用一次；生成后只显示一次，请立即复制给对方。
            </p>
          </div>
          <button
            onClick={generate}
            disabled={generating}
            className="rounded-full bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-700 disabled:opacity-40"
          >
            {generating ? "生成中…" : "生成密钥"}
          </button>
        </div>

        {newKey && (
          <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm text-emerald-400">
                新密钥（只显示这一次）
              </span>
              <button
                onClick={copyKey}
                className="rounded-full border border-emerald-500/40 px-3 py-1 text-xs text-emerald-300 hover:bg-emerald-500/10"
              >
                {copied ? "已复制" : "复制"}
              </button>
            </div>
            <div className="mt-2 break-all font-mono text-sm text-fg">
              {newKey.key}
            </div>
            <div className="mt-1 text-xs text-muted">
              有效期至 {new Date(newKey.expires_at).toLocaleString("zh-CN")}
            </div>
          </div>
        )}
      </div>

      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

      {locked.length > 0 && (
        <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
          <h2 className="font-bold text-amber-400">密钥错误锁定</h2>
          <p className="mt-1 text-xs text-muted">
            同一 IP 30 分钟内错误 2 次会锁定 30 分钟；朋友误输入可以直接解禁。
          </p>
          <div className="mt-3 space-y-2">
            {locked.map((item) => (
              <div
                key={item.ip}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/20 bg-surface/40 px-3 py-2 text-sm"
              >
                <span className="font-mono text-xs">{item.ip}</span>
                <span className="text-xs text-muted">
                  错误 {item.failures} 次 · 最近{" "}
                  {new Date(item.lastAttempt).toLocaleString("zh-CN")}
                </span>
                <button
                  onClick={() => unlock(item.ip)}
                  className="rounded-full border border-amber-500/40 px-3 py-1 text-xs text-amber-300 hover:bg-amber-500/10"
                >
                  解禁
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-4 rounded-xl border border-line bg-surface p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold">最近密钥</h2>
          <span className="text-xs text-muted">共 {keys.length} 个</span>
        </div>
        {loading ? (
          <p className="text-sm text-muted">加载中…</p>
        ) : keys.length === 0 ? (
          <p className="text-sm text-muted">还没有生成过密钥。</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-2 py-2">ID</th>
                  <th className="px-2 py-2">状态</th>
                  <th className="px-2 py-2">生成者</th>
                  <th className="px-2 py-2">创建时间</th>
                  <th className="px-2 py-2">到期时间</th>
                  <th className="px-2 py-2">操作</th>
                </tr>
              </thead>
              <tbody>
                {keys.map((key) => {
                  const meta =
                    STATUS_META[key.status] ?? {
                      label: key.status,
                      cls: "bg-zinc-500/15 text-zinc-400",
                    };
                  return (
                    <tr key={key.id} className="border-t border-line">
                      <td className="px-2 py-2 font-mono text-xs">#{key.id}</td>
                      <td className="px-2 py-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs ${meta.cls}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-xs text-muted">
                        {key.createdBy ?? "—"}
                      </td>
                      <td className="px-2 py-2 text-xs text-muted">
                        {new Date(key.createdAt).toLocaleString("zh-CN")}
                      </td>
                      <td className="px-2 py-2 text-xs text-muted">
                        {new Date(key.expiresAt).toLocaleString("zh-CN")}
                      </td>
                      <td className="px-2 py-2">
                        {key.status === "unused" && (
                          <button
                            onClick={() => revoke(key.id)}
                            className="text-xs text-red-400 hover:underline"
                          >
                            撤销
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
