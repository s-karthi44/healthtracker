"use client";

export function ProgressRing({
  value,
  max,
  label,
  displayValue,
  sublabel,
  color = "#10b981",
}: {
  value: number;
  max: number;
  label: string;
  displayValue: string;
  sublabel: string;
  color?: string;
}) {
  const size = 88;
  const stroke = 7;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const offset = circumference * (1 - pct);

  return (
    <div className="flex items-center gap-3.5 rounded-2xl bg-[#111827] border border-slate-800/90 p-4">
      <div className="relative h-[88px] w-[88px] shrink-0">
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="rgba(148,163,184,0.15)"
            strokeWidth={stroke}
            fill="none"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            fill="none"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-sm font-bold text-white">{Math.round(pct * 100)}%</span>
        </div>
      </div>
      <div className="min-w-0">
        <div className="text-xs font-medium uppercase tracking-wider text-slate-400">{label}</div>
        <div className="text-lg font-bold text-white truncate">{displayValue}</div>
        <div className="text-xs text-slate-400 truncate">{sublabel}</div>
      </div>
    </div>
  );
}

export function TrendLineChart({
  points,
  color = "#06b6d4",
  unit = "",
  height = 170,
}: {
  points: Array<{ label: string; value: number }>;
  color?: string;
  unit?: string;
  height?: number;
}) {
  if (points.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-xl border border-dashed border-slate-800 text-xs text-slate-500"
        style={{ height }}
      >
        No data points yet
      </div>
    );
  }

  const width = 560;
  const padX = 28;
  const padY = 22;
  const values = points.map((p) => p.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = maxVal - minVal || 1;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (idx / (points.length - 1)) * (width - padX * 2);
    const y = padY + (1 - (p.value - minVal) / span) * (height - padY * 2);
    return { x, y, ...p };
  });

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const areaPath =
    coords.length > 1
      ? `M ${coords[0].x},${height - padY} L ${coords.map((c) => `${c.x},${c.y}`).join(" L ")} L ${coords[coords.length - 1].x},${height - padY} Z`
      : "";

  const gradId = `grad-${color.replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke="rgba(148,163,184,0.18)"
          strokeWidth="1"
        />
        {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
        {coords.length > 1 && (
          <polyline
            fill="none"
            stroke={color}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polyline}
          />
        )}
        {coords.map((c, idx) => (
          <g key={`${c.label}-${idx}`}>
            <circle cx={c.x} cy={c.y} r={3.5} fill={color} stroke="#090d16" strokeWidth="1.5">
              <title>{`${c.label}: ${c.value}${unit ? ` ${unit}` : ""}`}</title>
            </circle>
          </g>
        ))}
      </svg>
      <div className="flex items-center justify-between text-[11px] text-slate-400 px-2 mt-1">
        <span>{points[0].label}</span>
        <span>
          Min {Math.round(minVal * 10) / 10}
          {unit ? ` ${unit}` : ""} · Max {Math.round(maxVal * 10) / 10}
          {unit ? ` ${unit}` : ""}
        </span>
        <span>{points[points.length - 1].label}</span>
      </div>
    </div>
  );
}

export function SleepStageBar({
  deep,
  rem,
  light,
  awake,
}: {
  deep: number;
  rem: number;
  light: number;
  awake: number;
}) {
  const total = deep + rem + light + awake;
  if (total <= 0) {
    return <div className="h-3 rounded-full bg-slate-800" />;
  }
  const pct = (v: number) => `${(v / total) * 100}%`;

  return (
    <div className="space-y-1.5">
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-800">
        {deep > 0 && <div style={{ width: pct(deep) }} className="bg-indigo-500" title={`Deep: ${deep}m`} />}
        {rem > 0 && <div style={{ width: pct(rem) }} className="bg-cyan-400" title={`REM: ${rem}m`} />}
        {light > 0 && <div style={{ width: pct(light) }} className="bg-sky-700" title={`Light: ${light}m`} />}
        {awake > 0 && <div style={{ width: pct(awake) }} className="bg-amber-400" title={`Awake: ${awake}m`} />}
      </div>
      <div className="flex flex-wrap gap-3 text-[11px] text-slate-400">
        <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-indigo-500" /> Deep {deep}m</span>
        <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-cyan-400" /> REM {rem}m</span>
        <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-sky-700" /> Light {light}m</span>
        <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-amber-400" /> Awake {awake}m</span>
      </div>
    </div>
  );
}
