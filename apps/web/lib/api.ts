"use client";

/** 同源请求：页面和 API Routes 都在 Vercel 上，不需要 CORS 或 base URL。 */
export async function api<T = unknown>(
  path: string,
  opts: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    ...((opts.headers as Record<string, string>) ?? {}),
  };
  if (opts.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(path, { ...opts, headers });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const detail = body?.error ?? body?.detail;
    let msg = `${res.status} ${res.statusText}`;
    if (typeof detail === "string") msg = detail;
    else if (Array.isArray(detail)) {
      msg = detail
        .map((d: unknown) =>
          typeof d === "string" ? d : ((d as { msg?: string })?.msg ?? JSON.stringify(d)),
        )
        .join("; ");
    }
    throw new Error(msg);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
