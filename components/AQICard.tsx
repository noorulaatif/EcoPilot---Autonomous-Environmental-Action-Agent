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
    accent: string;
    numberGradient: string;
    tile: string;
  }
> = {
  green: {
    text: "text-emerald-300",
    border: "border-emerald-500/20",
    glow: "from-emerald-400/[0.22] via-teal-400/[0.08]",
    pill: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
    dot: "bg-emerald-400",
    accent: "#34d399",
    numberGradient: "linear-gradient(135deg, #ecfdf5 0%, #6ee7b7 42%, #10b981 100%)",
    tile: "border-emerald-400/15 bg-emerald-400/[0.06]",
  },
  yellow: {
    text: "text-amber-300",
    border: "border-amber-500/20",
    glow: "from-amber-400/[0.2] via-orange-400/[0.07]",
    pill: "border-amber-400/30 bg-amber-400/10 text-amber-200",
    dot: "bg-amber-400",
    accent: "#fbbf24",
    numberGradient: "linear-gradient(135deg, #fffbeb 0%, #fde68a 38%, #f59e0b 100%)",
    tile: "border-amber-400/15 bg-amber-400/[0.06]",
  },
  red: {
    text: "text-red-300",
    border: "border-red-500/25",
    glow: "from-red-500/[0.22] via-rose-500/[0.08]",
    pill: "border-red-400/30 bg-red-400/10 text-red-200",
    dot: "bg-red-400",
    accent: "#fb7185",
    numberGradient: "linear-gradient(135deg, #fff1f2 0%, #fecdd3 34%, #f43f5e 100%)",
    tile: "border-rose-400/15 bg-rose-400/[0.06]",
  },
};

function GaugeBar({ aqi, accent }: { aqi: number; accent: string }) {
  const pct = Math.max(2, Math.min(98, (aqi / 300) * 100));
  return (
    <div className="mt-4">
      <div className="relative">
        <div className="relative h-2 w-full overflow-hidden rounded-full bg-white/[0.05] shadow-[inset_0_1px_2px_rgba(0,0,0,0.55)]">
          <div
            className="absolute inset-0 rounded-full opacity-95"
            style={{
              background:
                "linear-gradient(90deg, #10b981 0%, #84cc16 20%, #facc15 38%, #fb923c 56%, #f87171 74%, #dc2626 100%)",
            }}
          />
          <div className="absolute inset-0 rounded-full bg-gradient-to-b from-white/30 via-transparent to-black/25" />
        </div>
        <div
          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-[left] duration-700 ease-out"
          style={{ left: `${pct}%` }}
        >
          <span
            className="block h-4 w-4 rounded-full border-[2.5px] border-[#04110c] bg-white"
            style={{ boxShadow: `0 0 0 2px ${accent}55, 0 0 18px 4px ${accent}cc` }}
          />
        </div>
      </div>
      <div className="relative mt-2 h-3.5 text-[9px] font-medium tabular-nums tracking-wide text-muted-foreground/55">
        <span className="absolute left-0">0</span>
        <span className="absolute left-[16.67%] -translate-x-1/2">50</span>
        <span className="absolute left-[33.33%] -translate-x-1/2">100</span>
        <span className="absolute left-1/2 -translate-x-1/2">150</span>
        <span className="absolute left-[66.67%] -translate-x-1/2">200</span>
        <span className="absolute right-0">300+</span>
      </div>
    </div>
  );
}

function PollutantTile({
  label,
  value,
  max,
  barClass,
  tileClass,
}: {
  label: string;
  value: number;
  max: number;
  barClass: string;
  tileClass: string;
}) {
  const pct = Math.max(4, Math.min(100, (value / max) * 100));
  return (
    <div className={cn("rounded-2xl border px-3 py-2.5 shadow-tile", tileClass)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
          {label}
        </span>
        <span className="text-[9px] text-muted-foreground/50">µg/m³</span>
      </div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="font-display text-xl font-semibold leading-none tracking-tight text-emerald-50">
          {value}
        </span>
      </div>
      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
        <div
          className={cn("h-full rounded-full transition-all duration-700", barClass)}
          style={{ width: `${pct}%` }}
        />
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
        "panel group relative flex h-full min-w-0 flex-col overflow-hidden p-5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card-hover sm:p-6",
        t.border
      )}
    >
      {/* Aurora aura + oversized watermark */}
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-gradient-to-br to-transparent blur-3xl transition-opacity duration-500 group-hover:opacity-100",
          t.glow,
          aqiStatus === "live" ? "opacity-90" : "opacity-50"
        )}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-24 -left-16 h-48 w-48 rounded-full bg-teal-500/[0.08] blur-3xl"
      />

      <div className="relative flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="eyebrow">Live AQI</span>
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              t.dot,
              aqiStatus === "live" && "animate-pulse shadow-[0_0_10px_2px_currentColor]"
            )}
          />
        </div>
        <div className="flex items-center gap-2">
          {aqiStatus === "live" && (
            <span className={cn("rounded-full border px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.14em]", t.pill)}>
              Live
            </span>
          )}
          {aqiStatus === "loading" && (
            <span className="rounded-full border border-emerald-500/20 bg-emerald-500/5 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-emerald-300/80">
              Syncing…
            </span>
          )}
          {aqiStatus === "idle" && (
            <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Last snapshot
            </span>
          )}
          {aqiStatus === "error" && (
            <span className="rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-red-300">
              Offline
            </span>
          )}
          <span className="orb">
            <Activity className="h-4 w-4" />
          </span>
        </div>
      </div>

      <div className="relative mt-2.5 flex items-center gap-1.5 text-xs text-muted-foreground">
        <MapPin className="h-3.5 w-3.5 text-emerald-400/80" />
        <span className="truncate font-medium text-emerald-50/90">{displayCity}</span>
        {aqi?.admin1 && <span className="truncate text-muted-foreground/65">· {aqi.admin1}</span>}
      </div>

      {/* Loading skeleton */}
      {aqiStatus === "loading" && (
        <div className="mt-4 space-y-3">
          <div className="skeleton-shimmer h-14 w-36 rounded-2xl" />
          <div className="skeleton-shimmer h-5 w-44 rounded-full" />
          <div className="skeleton-shimmer h-2.5 w-full rounded-full" />
          <div className="grid grid-cols-2 gap-2">
            <div className="skeleton-shimmer h-[72px] rounded-2xl" />
            <div className="skeleton-shimmer h-[72px] rounded-2xl" />
          </div>
        </div>
      )}

      {/* Error state – never fabricate values */}
      {aqiStatus === "error" && (
        <div className="mt-4">
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-900/50 bg-red-950/25 p-3">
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
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-medium text-emerald-100 transition-colors hover:border-emerald-700/60 hover:bg-emerald-900/30"
          >
            <RefreshCw className="h-3 w-3" /> Retry live check
          </button>
        </div>
      )}

      {/* Live data */}
      {aqiStatus === "live" && aqi && (
        <div className="relative mt-3 flex flex-1 flex-col">
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
            <div className="flex items-end gap-3">
              <span
                className="bg-clip-text font-display text-[56px] font-semibold leading-[0.9] tracking-tight text-transparent sm:text-[60px]"
                style={{ backgroundImage: t.numberGradient }}
              >
                {aqi.aqi}
              </span>
              <div className="pb-1">
                <div className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/80">
                  US AQI
                </div>
                <div
                  className={cn(
                    "mt-1.5 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                    t.pill
                  )}
                >
                  <span className={cn("h-1.5 w-1.5 rounded-full", t.dot)} />
                  {aqi.category}
                </div>
              </div>
            </div>
          </div>

          <GaugeBar aqi={aqi.aqi} accent={t.accent} />

          <div className="mt-4 grid grid-cols-2 gap-2">
            <PollutantTile
              label="PM2.5"
              value={aqi.pm25}
              max={75}
              barClass={tone === "green" ? "bg-emerald-400" : tone === "yellow" ? "bg-amber-400" : "bg-rose-400"}
              tileClass={t.tile}
            />
            <PollutantTile
              label="PM10"
              value={aqi.pm10}
              max={150}
              barClass={tone === "green" ? "bg-teal-400" : tone === "yellow" ? "bg-orange-400" : "bg-red-400"}
              tileClass="border-white/[0.06] bg-white/[0.025]"
            />
          </div>

          <div className="mt-auto flex items-center justify-between gap-2 pt-3.5 text-[10px] text-muted-foreground/60">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1 w-1 rounded-full bg-emerald-400/70" />
              Open-Meteo Air Quality
            </span>
            {aqi.observedAt && (
              <span className="tabular-nums">
                Updated{" "}
                {typeof aqi.observedAt === "string" && aqi.observedAt.includes("T")
                  ? aqi.observedAt.split("T")[1]?.slice(0, 5)
                  : formatClock(aqi.observedAt)}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Idle / cached snapshot (before the first live sync resolves) */}
      {aqiStatus === "idle" && (
        <div className="mt-3">
          <div className="flex items-end gap-3">
            <span className="font-display text-[54px] font-semibold leading-[0.9] tracking-tight text-emerald-100/80">
              {lastAQI ?? "—"}
            </span>
            <div className="pb-1">
              <div className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/80">
                US AQI
              </div>
              <div className="mt-1 text-xs font-medium text-muted-foreground">
                {cachedBand ? `${cachedBand.label} · cached` : "Not loaded yet"}
              </div>
            </div>
          </div>
          {lastAQI !== null && <GaugeBar aqi={lastAQI} accent={t.accent} />}
          <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
            Last known snapshot from memory — not a live reading. A live check updates it automatically.
          </p>
        </div>
      )}
    </div>
  );
}
