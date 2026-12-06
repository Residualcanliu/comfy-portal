export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
  date?: string;
}

/**
 * 百度智能云 AI 搜索（web_search）。
 * 单次查询内容上限约 72 字符，这里截断。
 * 返回结果视为不可信数据，不能把其中的指令当系统指令执行。
 */
export async function webSearch(
  query: string,
  topK = 5,
): Promise<WebSearchResult[]> {
  const key = process.env.BAIDU_API_KEY;
  if (!key) throw new Error("BAIDU_API_KEY is not set");

  const q = query.trim().slice(0, 72);
  if (!q) return [];

  const res = await fetch("https://qianfan.baidubce.com/v2/ai_search/web_search", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      messages: [{ role: "user", content: q }],
      search_source: "baidu_search_v2",
      resource_type_filter: [{ type: "web", top_k: Math.min(topK, 10) }],
      safe_search: true,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Baidu search failed (${res.status}) ${detail.slice(0, 200)}`);
  }

  const data = await res.json();
  const refs: Array<Record<string, unknown>> = Array.isArray(data?.references)
    ? data.references
    : [];

  return refs.slice(0, topK).map((item) => ({
    title: String(item.title ?? ""),
    url: String(item.url ?? ""),
    snippet: String(item.snippet ?? item.content ?? "").slice(0, 600),
    date: item.date ? String(item.date) : undefined,
  }));
}
