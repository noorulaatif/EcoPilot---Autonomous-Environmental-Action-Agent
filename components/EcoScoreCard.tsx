"use client";

import { Leaf } from "lucide-react";

import { computeEcoScore, type EcoScoreTone } from "@/lib/ecoScore";
import { useEcoStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const TONE: Record<
  EcoScoreTone,
  {
    text: string;
    stroke: string;
    strokeTo: string;
    bar: string;
    pill: string;
    glow: string;
    numberGradient: string;
  }
> = {
  emerald: {
    text: "text-emerald-300",
    stroke: "#34d399",
    strokeTo: "#0d9488",
    bar: "bg-gradient-to-r from-emerald-400 to-teal-400",
    pill: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
    glow: "from-emerald-400/[0.2]",
    numberGradient: "linear-gradient(135deg, #ecfdf5 0%, #6ee7b7 45%, #10b981 100%)",
  },
  lime: {
    text: "text-lime-300",
    stroke: "#a3e635",
    strokeTo: "#10b981",
    bar: "bg-gradient-to-r from-lime-300 to-emerald-400",
    pill: "border-lime-400/30 bg-lime-400/10 text-lime-200",
    glow: "from-lime-400/[0.18]",
    numberGradient: "linear-gradient(135deg, #f7fee7 0%, #bef264 45%, #65a30d 100%)",
  },
  amber: {
    text: "text-amber-300",
    stroke: "#fbbf24",
    strokeTo: "#f59e0b",
    bar: "bg-gradient-to-r from-amber-300 to-orange-400",
    pill: "border-amber-400/30 bg-amber-400/10 text-amber-200",
    glow: "from-amber-400/[0.18]",
    numberGradient: "linear-gradient(135deg, #fffbeb 0%, #fde68a 42%, #f59e0b 100%)",
  },
  orange: {
    text: "text-orange-300",
    stroke: "#fb923c",
    strokeTo: "#f97316",
    bar: "bg-gradient-to-r from-orange-300 to-orange-500",
    pill: "border-orange-400/30 bg-orange-400/10 text-orange-200",
    glow: "from-orange-400/[0.18]",
    numberGradient: "linear-gradient(135deg, #fff7ed 0%, #fdba74 42%, #ea580c 100%)",
  },
  red: {
    text: "text-red-300",
    stroke: "#fb7185",
    strokeTo: "#e11d48",
    bar: "bg-gradient-to-r from-rose-300 to-rose-500",
    pill: "border-rose-400/30 bg-rose-400/10 text-rose-200",
    glow: "from-rose-400/[0.2]",
    numberGradient: "linear-gradient(135deg, #fff1f2 0%, #fda4af 40%, #e11d48 100%)",
  },
};

const RADIUS = 44;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const VIEW = 120;

export function EcoScoreCard() {
  const aqi = useEcoStore((s) => s.aqi);
  const weather = useEcoStore((s) => s.weather);
  const lastAQI = useEcoStore((s) => s.lastAQI);
  const userActions = useEcoStore((s) => s.userActions);
  const aqiStatus = useEcoStore((s) => s.aqiStatus);

  const doneActions = userActions.filter((a) => a.status === "Done").length;
  const result = computeEcoScore({
    aqi: aqiStatus === "live" && aqi ? aqi.aqi : lastAQI,
    tempC: weather?.temperatureC ?? null,
    humidity: weather?.humidity ?? null,
    rainMm: weather?.precipitationMm ?? null,
    doneActions,
  });
  const t = TONE[result.tone];
  const dashOffset = CIRCUMFERENCE * (1 - result.score / 100);
  const gradId = "ecoscore-stroke";

  return (
    <div className="panel group relative flex h-full min-w-0 flex-col overflow-hidden p-5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card-hover sm:p-6">
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-gradient-to-br to-transparent blur-3xl transition-opacity duration-500 group-hover:opacity-100",
          t.glow,
          "opacity-70"
        )}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-24 -left-20 h-48 w-48 rounded-full bg-teal-500/[0.07] blur-3xl"
      />

      <div className="relative flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="eyebrow">Eco Score</span>
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_10px_2px_rgba(52,211,153,0.6)]" />
        </div>
        <span className="orb">
          <Leaf className="h-4 w-4" />
        </span>
      </div>

      <div className="relative mt-3 flex items-center gap-4">
        {/* Gradient gauge with tick ring */}
        <div className="relative h-[112px] w-[112px] shrink-0">
          <div className="absolute inset-2 rounded-full bg-emerald-400/[0.07] blur-xl" aria-hidden />
          <svg viewBox={`0 0 ${VIEW} ${VIEW}`} className="relative h-full w-full -rotate-90">
            <defs>
              <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={t.stroke} />
                <stop offset="100%" stopColor={t.strokeTo} />
              </linearGradient>
            </defs>
            {/* Outer tick ring */}
            <circle
              cx="60"
              cy="60"
              r="55"
              fill="none"
              stroke="rgba(255,255,255,0.13)"
              strokeWidth="1.6"
              strokeDasharray="1.4 4.6"
              strokeLinecap="round"
            />
            {/* Track */}
            <circle
              cx="60"
              cy="60"
              r={RADIUS}
              fill="none"
              stroke="rgba(255,255,255,0.07)"
              strokeWidth="8"
            />
            {/* Progress */}
            <circle
              cx="60"
              cy="60"
              r={RADIUS}
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset] duration-1000 ease-out"
              style={{ filter: `drop-shadow(0 0 6px ${t.stroke}80)` }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span
              className="bg-clip-text font-display text-[34px] font-semibold leading-none tracking-tight text-transparent"
              style={{ backgroundImage: t.numberGradient }}
            >
              {result.score}
            </span>
            <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/75">
              / 100
            </span>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
              t.pill
            )}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {result.label}
          </span>
          <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted-foreground">
            Weighted from air quality (55%), weather comfort (25%) and your completed eco actions
            (20%).
          </p>
        </div>
      </div>

      {/* Factor rows */}
      <div className="relative mt-4 space-y-2">
        {result.factors.map((f, i) => (
          <div
            key={f.key}
            className="rounded-2xl border border-white/[0.055] bg-white/[0.022] px-3 py-2.5 shadow-tile transition-colors hover:border-white/[0.1] hover:bg-white/[0.035]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="font-mono text-[9px] font-semibold text-emerald-300/45">
                  0{i + 1}
                </span>
                <span className="truncate text-[11.5px] font-semibold text-emerald-50/90">
                  {f.label}
                </span>
              </div>
              <div className="flex shrink-0 items-baseline gap-1 whitespace-nowrap tabular-nums">
                <span className="text-[13px] font-semibold text-emerald-50">{f.score}</span>
                <span className="text-[10px] text-muted-foreground/60">
                  · {Math.round(f.weight * 100)}%
                </span>
              </div>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className={cn("h-full rounded-full transition-all duration-700", t.bar)}
                style={{ width: `${Math.max(4, f.score)}%` }}
              />
            </div>
            <div className="mt-1.5 text-[10px] leading-[1.45] text-muted-foreground/70">
              {f.note}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
