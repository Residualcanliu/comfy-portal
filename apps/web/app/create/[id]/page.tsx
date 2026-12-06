"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import Spinner from "@/components/Spinner";

interface Slot {
  key: string;
  type: string;
  label: string;
  required?: boolean;
  min?: number;
  max?: number;
  default?: unknown;
}

interface WorkflowDetail {
  id: string;
  name: string;
  description: string;
  slots: Slot[];
}

const STYLES: { key: string; label: string; prompt: string }[] = [
  { key: "photo", label: "写实摄影", prompt: "photorealistic, 8k, sharp focus, natural lighting, shot on DSLR, 85mm lens" },
  { key: "cyberpunk", label: "赛博朋克", prompt: "cyberpunk style, neon lights, futuristic city, holographic, high contrast" },
  { key: "ink", label: "水墨国风", prompt: "traditional chinese ink wash painting, watercolor, elegant brush strokes, minimalist" },
  { key: "anime", label: "动漫", prompt: "anime style, clean lineart, cel shading, vibrant colors, studio ghibli aesthetic" },
  { key: "cinematic", label: "电影感", prompt: "cinematic lighting, film grain, dramatic shadows, anamorphic lens, moody atmosphere" },
  { key: "oil", label: "油画", prompt: "oil painting, impasto texture, classical art, chiaroscuro, masterpiece" },
  { key: "3d", label: "3D 渲染", prompt: "3d render, octane, blender, ray tracing, subsurface scattering, highly detailed" },
  { key: "minimal", label: "极简", prompt: "minimalist, clean, flat design, lots of negative space" },
];

type PresetKey = "fast" | "balanced" | "quality";

export default function Create() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [wf, setWf] = useState<WorkflowDetail | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [defaultSteps, setDefaultSteps] = useState(30);
  const [preset, setPreset] = useState<PresetKey>("balanced");
  const [styleKey, setStyleKey] = useState<string>("");
  const [customStyle, setCustomStyle] = useState<string>("");
  const [err, setErr] = useState("");
  const [generationKey, setGenerationKey] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api<WorkflowDetail>(`/api/workflows/${id}`)
      .then((w) => {
        setWf(w);
        const init: Record<string, string> = {};
        let steps = 30;
        for (const s of w.slots) {
          if (s.default !== undefined && s.default !== null) {
            init[s.key] = String(s.default);
          }
          if (s.key === "steps") steps = Number(s.default ?? 30);
        }
        setDefaultSteps(steps);
        setValues(init);
      })
      .catch((e) => setErr((e as Error).message));
  }, [id]);

  const presets: Record<PresetKey, { label: string; hint: string; steps: number }> = {
    fast: { label: "快速", hint: "更快", steps: Math.max(15, Math.round(defaultSteps * 0.6)) },
    balanced: { label: "均衡", hint: "推荐", steps: defaultSteps },
    quality: { label: "精细", hint: "更慢更细", steps: Math.min(150, Math.round(defaultSteps * 1.4)) },
  };

  function applyPreset(key: PresetKey) {
    setPreset(key);
    setValues((v) => ({ ...v, steps: String(presets[key].steps) }));
  }

  async function submit() {
    if (!wf || submitting) return;
    setErr("");
    setSubmitting(true);

    const key = generationKey.trim();
    if (!key) {
      setErr("请输入一次性密钥");
      setSubmitting(false);
      return;
    }

    const stylePrompt =
      styleKey === "custom"
        ? customStyle.trim()
        : (STYLES.find((s) => s.key === styleKey)?.prompt ?? "");
    const basePrompt = (values["prompt"] ?? "").trim();
    const params = {
      ...values,
      prompt: basePrompt + (stylePrompt ? `, ${stylePrompt}` : ""),
    };

    try {
      const task = await api<{ id: number }>("/api/tasks", {
        method: "POST",
        body: JSON.stringify({
          workflow_id: wf.id,
          params,
          generation_key: key,
        }),
      });
      router.push(`/tasks/${task.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setSubmitting(false);
    }
  }

  if (wf === null) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
        {err ? (
          <>
            <p className="text-sm text-red-400">加载失败：{err}</p>
            <button
              onClick={() => window.location.reload()}
              className="rounded-full border border-line px-4 py-1.5 text-sm transition hover:border-muted"
            >
              重试
            </button>
          </>
        ) : (
          <>
            <Spinner className="h-8 w-8 text-accent" />
            <p className="text-sm text-muted">正在加载工作流…</p>
          </>
        )}
      </div>
    );
  }

  const inputCls =
    "mt-1 w-full rounded border border-line bg-surface px-3 py-2 text-sm text-fg placeholder:text-muted";
  const chip = (key: string) =>
    `rounded-full border px-3 py-1 text-sm transition ${
      styleKey === key
        ? "border-accent bg-accent/10 text-fg"
        : "border-line bg-surface text-muted hover:border-muted"
    }`;

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        href="/"
        className="mb-5 inline-flex items-center gap-1.5 text-sm text-muted transition hover:text-fg"
      >
        ← 返回主页
      </Link>

      <h2 className="text-xl font-semibold">{wf.name}</h2>
      <p className="mt-1 text-sm text-muted">{wf.description}</p>

      <div className="mt-5">
        <div className="mb-1.5 text-sm text-muted">一次性密钥</div>
        <input
          value={generationKey}
          onChange={(e) => setGenerationKey(e.target.value)}
          placeholder="cp_..."
          autoComplete="off"
          className={inputCls}
        />
        <p className="mt-1 text-xs text-muted">
          30 分钟有效、仅可使用一次；需要向管理员索取。
        </p>
      </div>

      <div className="mt-5">
        <div className="mb-1.5 text-sm text-muted">画质</div>
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(presets) as PresetKey[]).map((k) => (
            <button
              key={k}
              onClick={() => applyPreset(k)}
              className={`rounded-lg border px-2 py-2 text-center transition ${
                preset === k
                  ? "border-accent bg-accent/10 text-fg"
                  : "border-line bg-surface text-muted hover:border-muted"
              }`}
            >
              <div className="text-sm font-semibold">{presets[k].label}</div>
              <div className="mt-0.5 text-xs opacity-70">{presets[k].hint}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5">
        <div className="mb-1.5 text-sm text-muted">风格（可选）</div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setStyleKey("")} className={chip("")}>
            无
          </button>
          {STYLES.map((s) => (
            <button key={s.key} onClick={() => setStyleKey(s.key)} className={chip(s.key)}>
              {s.label}
            </button>
          ))}
          <button onClick={() => setStyleKey("custom")} className={chip("custom")}>
            自定义
          </button>
        </div>
        {styleKey === "custom" && (
          <input
            value={customStyle}
            onChange={(e) => setCustomStyle(e.target.value)}
            placeholder="输入自定义风格词，如：steampunk, watercolor, fantasy art…"
            className={inputCls}
          />
        )}
      </div>

      <div className="mt-5 space-y-4">
        {wf.slots.map((s) => (
          <label key={s.key} className="block">
            <span className="text-sm text-muted">
              {s.label}
              {s.required ? " *" : ""}
            </span>
            {s.type === "text" ? (
              <textarea
                rows={s.key === "negative_prompt" ? 2 : 3}
                value={values[s.key] ?? ""}
                onChange={(e) => setValues({ ...values, [s.key]: e.target.value })}
                className={inputCls}
              />
            ) : (
              <input
                type="number"
                step={s.type === "float" ? "0.1" : "1"}
                min={s.min}
                max={s.max}
                value={values[s.key] ?? ""}
                onChange={(e) => setValues({ ...values, [s.key]: e.target.value })}
                className={inputCls}
              />
            )}
          </label>
        ))}

        {err && <p className="text-sm text-red-400">{err}</p>}

        <button
          onClick={submit}
          disabled={submitting}
          className="w-full rounded bg-gradient-to-r from-violet-500 to-blue-500 py-2 font-medium text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {submitting ? "提交中…" : "加入生成队列"}
        </button>
        <p className="text-xs text-muted">
          提交后跳转到任务页；主机关机时任务会排队，开机后自动执行。
        </p>
      </div>
    </div>
  );
}
