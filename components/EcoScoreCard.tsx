"use client";

import { Leaf } from "lucide-react";

import { computeEcoScore, type EcoScoreTone } from "@/lib/ecoScore";
import { useEcoStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const TONE: Record<EcoScoreTone, { text: string; stroke: string; bar: string; pill: string }> = {
  emerald: {
    text: "text-emerald-300",
    stroke: "#34d399",
    bar: "bg-emerald-400",
    pill: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  },
  lime: {
    text: "text-lime-300",
    stroke: "#a3e635",
    bar: "bg-lime-400",
    pill: "border-lime-500/30 bg-lime-500/10 text-lime-300",
  },
  amber: {
    text: "text-amber-300",
    stroke: "#fbbf24",
    bar: "bg-amber-400",
    pill: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  },
  orange: {
    text: "text-orange-300",
    stroke: "#fb923c",
    bar: "bg-orange-400",
    pill: "border-orange-500/30 bg-orange-500/10 text-orange-300",
  },
  red: {
    text: "text-red-300",
    stroke: "#f87171",
    bar: "bg-red-400",
    pill: "border-red-500/30 bg-red-500/10 text-red-300",
  },
};

const RADIUS = 40;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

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

  return (
    <div className="panel group relative h-full overflow-hidden p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-700/50">
      <div className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full bg-gradient-to-br from-emerald-400/[0.14] to-transparent blur-2xl" />

      <div className="relative flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="eyebrow">Eco Score</span>
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        </div>
        <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.03] text-emerald-300/80">
          <Leaf className="h-4 w-4" />
        </span>
      </div>

      <div className="relative mt-3 flex items-center gap-3.5">
        <div className="relative h-[96px] w-[96px] shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
            <circle
              cx="50"
              cy="50"
              r={RADIUS}
              fill="none"
              stroke="rgba(255,255,255,0.06)"
              strokeWidth="8"
            />
            <circle
              cx="50"
              cy="50"
              r={RADIUS}
              fill="none"
              stroke={t.stroke}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset] duration-1000 ease-out"
              style={{ filter: `drop-shadow(0 0 6px ${t.stroke}66)` }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={cn("font-display text-3xl font-semibold leading-none", t.text)}>
              {result.score}
            </span>
            <span className="mt-0.5 text-[9px] font-medium uppercase tracking-wider text-muted-foreground">
              / 100
            </span>
          </div>
        </div>

        <div className="min-w-0">
          <span
            className={cn(
              "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
              t.pill
            )}
          >
            {result.label}
          </span>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            Weighted from AQI (55%), weather comfort (25%) and your completed eco actions (20%).
          </p>
        </div>
      </div>

      <div className="relative mt-4 grid grid-cols-3 gap-2">
        {result.factors.map((f) => (
          <div
            key={f.key}
            className="min-w-0 rounded-xl border border-white/[0.05] bg-white/[0.025] px-2 py-2 sm:px-2.5"
          >
            <div className="flex min-h-[24px] items-start text-[9.5px] font-medium uppercase leading-[1.25] tracking-wide text-muted-foreground">
              <span className="min-w-0">{f.label}</span>
            </div>
            <div className="mt-0.5 flex items-baseline gap-1 whitespace-nowrap">
              <span className="text-sm font-semibold text-emerald-50">{f.score}</span>
              <span className="text-[10px] text-muted-foreground/70">
                · {Math.round(f.weight * 100)}%
              </span>
            </div>
            <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className={cn("h-full rounded-full transition-all duration-700", t.bar)}
                style={{ width: `${Math.max(4, f.score)}%` }}
              />
            </div>
            <div
              className="mt-1.5 line-clamp-2 min-h-[28px] text-[10px] leading-[1.4] text-muted-foreground/80"
              title={f.note}
            >
              {f.note}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
