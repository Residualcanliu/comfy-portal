interface DailyPoint {
  day: string;
  success: number;
  failed: number;
}

export function DailyChart({ data }: { data: DailyPoint[] }) {
  if (!data.length) {
    return (
      <p className="py-10 text-center text-sm text-muted">暂无任务数据</p>
    );
  }

  const width = 640;
  const height = 200;
  const padX = 32;
  const padY = 24;
  const max = Math.max(1, ...data.map((d) => d.success + d.failed));

  const x = (index: number) =>
    data.length === 1
      ? width / 2
      : padX + (index * (width - padX * 2)) / (data.length - 1);
  const y = (value: number) =>
    height - padY - (value / max) * (height - padY * 2);

  const path = (key: "success" | "failed") =>
    data
      .map((d, i) => `${i === 0 ? "M" : "L"} ${x(i)} ${y(d[key])}`)
      .join(" ");

  return (
    <div>
      <div className="mb-2 flex items-center gap-4 text-xs text-muted">
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-violet-500" />
          成功
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-red-400" />
          失败
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <line
            key={t}
            x1={padX}
            x2={width - padX}
            y1={y(max * t)}
            y2={y(max * t)}
            stroke="currentColor"
            strokeOpacity="0.08"
          />
        ))}
        {[0, 0.5, 1].map((t) => (
          <text
            key={t}
            x={4}
            y={y(max * t) + 4}
            className="fill-current text-[9px] text-muted"
          >
            {Math.round(max * t)}
          </text>
        ))}
        <path
          d={path("success")}
          fill="none"
          stroke="#8b5cf6"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={path("failed")}
          fill="none"
          stroke="#f87171"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {data.map((d, i) => (
          <g key={d.day}>
            <circle cx={x(i)} cy={y(d.success)} r="3" fill="#8b5cf6" />
            <circle cx={x(i)} cy={y(d.failed)} r="3" fill="#f87171" />
            {i % 2 === 0 && (
              <text
                x={x(i)}
                y={height - 6}
                textAnchor="middle"
                className="fill-current text-[8px] text-muted"
              >
                {d.day.slice(5)}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

const MODELS = [
  { name: "SD1.5", cold: 20.1, warm: 5.8 },
  { name: "SDXL", cold: 49.5, warm: 7.1 },
  { name: "FLUX.1-dev", cold: 98.7, warm: 38.2 },
];

export function ModelTimeChart() {
  const max = 100;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 text-xs text-muted">
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-zinc-400" />
          冷启动
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-violet-500" />
          热态
        </span>
      </div>
      {MODELS.map((model) => (
        <div key={model.name}>
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium">{model.name}</span>
            <span className="text-muted">
              冷 {model.cold}s · 热 {model.warm}s
            </span>
          </div>
          <div className="mt-1.5 space-y-1">
            <div className="h-2 overflow-hidden rounded-full bg-surface-hover">
              <div
                className="h-full rounded-full bg-zinc-400/60"
                style={{ width: `${Math.min(100, (model.cold / max) * 100)}%` }}
              />
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-hover">
              <div
                className="h-full rounded-full bg-gradient-to-r from-violet-500 to-blue-500"
                style={{ width: `${Math.min(100, (model.warm / max) * 100)}%` }}
              />
            </div>
          </div>
        </div>
      ))}
      <p className="text-xs text-muted">实测于 RTX 4090D · 单位秒</p>
    </div>
  );
}
