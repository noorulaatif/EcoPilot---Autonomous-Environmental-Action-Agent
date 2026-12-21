"use client";

import { Activity, AlertTriangle, MapPin, RefreshCw } from "lucide-react";

import { syncLiveData } from "@/lib/sync";
import { formatClock, getAqiBand } from "@/lib/format";
import { useEcoStore } from "@/lib/store";
import type { AqiTone } from "@/lib/types";
import { cn } from "@/lib/utils";

const TONE: Record<
  AqiTone,
  {
    text: string;
    border: string;
    glow: string;
    pill: string;
    dot: string;
    marker: string;
  }
> = {
  green: {
    text: "text-emerald-300",
    border: "border-emerald-500/25",
    glow: "from-emerald-500/[0.18]",
    pill: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
    marker: "bg-emerald-200 shadow-[0_0_14px_3px_rgba(52,211,153,0.75)]",
  },
  yellow: {
    text: "text-amber-300",
    border: "border-amber-500/25",
    glow: "from-amber-500/[0.16]",
    pill: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
    marker: "bg-amber-200 shadow-[0_0_14px_3px_rgba(251,191,36,0.75)]",
  },
  red: {
    text: "text-red-300",
    border: "border-red-500/30",
    glow: "from-red-500/[0.18]",
    pill: "border-red-500/30 bg-red-500/10 text-red-300",
    dot: "bg-red-400",
    marker: "bg-red-200 shadow-[0_0_14px_3px_rgba(248,113,113,0.8)]",
  },
};

function GaugeBar({ aqi }: { aqi: number }) {
  const pct = Math.max(1.5, Math.min(98.5, (aqi / 300) * 100));
  return (
    <div className="mt-4">
      <div className="relative h-1.5 w-full rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-red-500 opacity-90" />
      <div className="relative h-3">
        <div
          className="absolute top-[-7px] h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-[#04100b] bg-white shadow-[0_0_10px_2px_rgba(255,255,255,0.35)] transition-all duration-700"
          style={{ left: `${pct}%` }}
        />
      </div>
      <div className="flex justify-between text-[9px] font-medium tracking-wide text-muted-foreground/70">
        <span>0</span>
        <span>50</span>
        <span>100</span>
        <span>150</span>
        <span>200</span>
        <span>300+</span>
      </div>
    </div>
  );
}

export function AQICard() {
  const aqi = useEcoStore((s) => s.aqi);
  const aqiStatus = useEcoStore((s) => s.aqiStatus);
  const aqiError = useEcoStore((s) => s.aqiError);
  const lastAQI = useEcoStore((s) => s.lastAQI);
  const location = useEcoStore((s) => s.location);

  // Cached snapshot (idle) → display honestly as "last snapshot", never as live.
  const cachedBand = lastAQI !== null ? getAqiBand(lastAQI) : null;
  const tone: AqiTone = aqi ? aqi.tone : cachedBand?.tone ?? "green";
  const t = TONE[tone];
  const displayCity = aqi?.city || location || "Tenkasi";

  return (
    <div
      className={cn(
        "panel group relative overflow-hidden p-5 transition-all duration-300 hover:-translate-y-0.5",
        t.border
      )}
    >
      <div
        className={cn(
          "pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-gradient-to-br to-transparent blur-2xl transition-opacity duration-500 group-hover:opacity-100",
          t.glow,
          aqiStatus === "live" ? "opacity-90" : "opacity-50"
        )}
      />

      <div className="relative flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="eyebrow">Live AQI</span>
          <span className={cn("h-1.5 w-1.5 rounded-full", t.dot, aqiStatus === "live" && "animate-pulse")} />
        </div>
        <div className="flex items-center gap-2">
          {aqiStatus === "live" && (
            <span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider", t.pill)}>
              Live
            </span>
          )}
          {aqiStatus === "loading" && (
            <span className="rounded-full border border-emerald-500/20 bg-emerald-500/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300/80">
              Syncing…
            </span>
          )}
          {aqiStatus === "idle" && (
            <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Last snapshot
            </span>
          )}
          {aqiStatus === "error" && (
            <span className="rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-red-300">
              Offline
            </span>
          )}
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.03] text-emerald-300/80">
            <Activity className="h-4 w-4" />
          </span>
        </div>
      </div>

      <div className="relative mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
        <MapPin className="h-3.5 w-3.5 text-emerald-400/80" />
        <span className="font-medium text-emerald-50/90">{displayCity}</span>
        {aqi?.admin1 && <span className="truncate text-muted-foreground/70">· {aqi.admin1}</span>}
      </div>

      {/* Loading skeleton */}
      {aqiStatus === "loading" && (
        <div className="mt-4 space-y-3">
          <div className="skeleton-shimmer h-12 w-32 rounded-xl" />
          <div className="skeleton-shimmer h-5 w-44 rounded-full" />
          <div className="skeleton-shimmer h-2 w-full rounded-full" />
          <div className="flex gap-2">
            <div className="skeleton-shimmer h-6 w-28 rounded-lg" />
            <div className="skeleton-shimmer h-6 w-28 rounded-lg" />
          </div>
        </div>
      )}

      {/* Error state – never fabricate values */}
      {aqiStatus === "error" && (
        <div className="mt-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-red-900/50 bg-red-950/25 p-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-red-100">Live data unavailable, try again.</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-red-200/60">
                {aqiError && aqiError !== "Live data unavailable, try again."
                  ? aqiError
                  : "The live air quality service did not respond. EcoPilot will not guess an AQI."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void syncLiveData()}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-medium text-emerald-100 transition-colors hover:border-emerald-700/60 hover:bg-emerald-900/30"
          >
            <RefreshCw className="h-3 w-3" /> Retry live check
          </button>
        </div>
      )}

      {/* Live data */}
      {aqiStatus === "live" && aqi && (
        <div className="mt-2">
          <div className="flex items-end gap-3">
            <span className={cn("font-display text-5xl font-semibold leading-none tracking-tight", t.text)}>
              {aqi.aqi}
            </span>
            <div className="pb-0.5">
              <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">US AQI</div>
              <div className="mt-1 text-xs font-medium text-emerald-50/90">{aqi.category}</div>
            </div>
          </div>
          <GaugeBar aqi={aqi.aqi} />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="chip">
              PM2.5 <span className="font-semibold text-emerald-100">{aqi.pm25}</span>
              <span className="text-muted-foreground/60">µg/m³</span>
            </span>
            <span className="chip">
              PM10 <span className="font-semibold text-emerald-100">{aqi.pm10}</span>
              <span className="text-muted-foreground/60">µg/m³</span>
            </span>
            {aqi.observedAt && (
              <span className="ml-auto text-[10px] text-muted-foreground/60">
                Updated {typeof aqi.observedAt === "string" && aqi.observedAt.includes("T")
                  ? aqi.observedAt.split("T")[1]?.slice(0, 5)
                  : formatClock(aqi.observedAt)}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Idle / cached snapshot (before the first live sync resolves) */}
      {aqiStatus === "idle" && (
        <div className="mt-2">
          <div className="flex items-end gap-3">
            <span className="font-display text-5xl font-semibold leading-none tracking-tight text-emerald-100/80">
              {lastAQI ?? "—"}
            </span>
            <div className="pb-0.5">
              <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">US AQI</div>
              <div className="mt-1 text-xs font-medium text-muted-foreground">
                {cachedBand ? `${cachedBand.label} · cached` : "Not loaded yet"}
              </div>
            </div>
          </div>
          {lastAQI !== null && <GaugeBar aqi={lastAQI} />}
          <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
            Last known snapshot from memory — not a live reading. A live check updates it automatically.
          </p>
        </div>
      )}
    </div>
  );
}
