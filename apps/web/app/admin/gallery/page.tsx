"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

interface Artifact {
  id: number;
  taskId: number | null;
  url: string;
  width: number;
  height: number;
  sizeBytes: number;
  createdAt: string;
}

export default function AdminGallery() {
  const [items, setItems] = useState<Artifact[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/gallery");
      if (res.status === 401) {
        window.location.href = "/admin/login";
        return;
      }
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      setItems(await res.json());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    if (!selected) return;
    setFile(selected);
    const objectUrl = URL.createObjectURL(selected);
    setPreview(objectUrl);
    const image = new Image();
    image.onload = () => {
      setWidth(image.naturalWidth);
      setHeight(image.naturalHeight);
    };
    image.src = objectUrl;
  }

  async function upload() {
    if (!file || !width || !height || uploading) return;
    setUploading(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("width", String(width));
      form.append("height", String(height));
      const res = await fetch("/api/admin/gallery", {
        method: "POST",
        body: form,
      });
      if (res.status === 401) {
        window.location.href = "/admin/login";
        return;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error((body as { error?: string } | null)?.error ?? "上传失败");
      }
      setFile(null);
      setPreview("");
      setWidth(0);
      setHeight(0);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  async function remove(id: number) {
    if (!confirm("确定删除这张作品吗？")) return;
    const res = await fetch(`/api/admin/gallery?id=${id}`, { method: "DELETE" });
    if (res.status === 401) {
      window.location.href = "/admin/login";
      return;
    }
    if (!res.ok) {
      setError("删除失败");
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
          <Link href="/" className="text-sm text-muted hover:text-fg">
            ← 返回主页
          </Link>
          <h1 className="mt-2 text-2xl font-black tracking-tight">画廊管理</h1>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Link
            href="/admin/logs"
            className="rounded-full border border-line px-3 py-1.5 text-muted hover:text-fg"
          >
            Agent 日志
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
        <h2 className="font-bold">上传新作品</h2>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={onFileChange}
            className="text-sm text-muted"
          />
          {preview && (
            <img
              src={preview}
              alt="预览"
              className="h-16 w-16 rounded object-cover"
            />
          )}
          {width > 0 && (
            <span className="text-xs text-muted">
              {width} × {height}
            </span>
          )}
          <button
            onClick={upload}
            disabled={!file || !width || !height || uploading}
            className="rounded-full bg-zinc-900 px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-zinc-700 disabled:opacity-40"
          >
            {uploading ? "上传中…" : "上传"}
          </button>
        </div>
      </div>

      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

      {loading ? (
        <p className="mt-6 text-sm text-muted">加载中…</p>
      ) : items.length === 0 ? (
        <p className="mt-6 text-sm text-muted">暂无作品。</p>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {items.map((item) => (
            <div
              key={item.id}
              className="overflow-hidden rounded-xl border border-line bg-surface"
            >
              <a href={item.url} target="_blank" rel="noreferrer">
                <img
                  src={item.url}
                  alt={`作品 ${item.id}`}
                  className="aspect-square w-full object-cover"
                />
              </a>
              <div className="flex items-center justify-between gap-2 p-2 text-xs text-muted">
                <span>
                  #{item.id} · {item.width}×{item.height}
                </span>
                <button
                  onClick={() => remove(item.id)}
                  className="rounded-full bg-red-500/15 px-2 py-1 text-red-400 transition hover:bg-red-500/25"
                >
                  删除
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
