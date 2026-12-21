"use client";

import {
  AlertTriangle,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Droplets,
  MapPin,
  RefreshCw,
  Snowflake,
  Sun,
  Thermometer,
  Umbrella,
  Wind,
  type LucideIcon,
} from "lucide-react";

import { decodeWeatherCode, round1, type WeatherIconKey } from "@/lib/format";
import { useEcoStore } from "@/lib/store";
import { syncLiveData } from "@/lib/sync";
import { cn } from "@/lib/utils";

const WEATHER_ICONS: Record<WeatherIconKey, LucideIcon> = {
  sun: Sun,
  "cloud-sun": CloudSun,
  cloud: Cloud,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  snow: Snowflake,
  storm: CloudLightning,
};

/** Condition-based aura: blob gradient, temperature gradient, icon orb classes. */
const AURA: Record<
  WeatherIconKey,
  { blob: string; temp: string; orb: string; bar: string }
> = {
  sun: {
    blob: "from-amber-400/[0.22] via-orange-400/[0.08]",
    temp: "linear-gradient(135deg, #fffbeb 0%, #fde68a 40%, #fb923c 100%)",
    orb: "border-amber-300/25 text-amber-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_14px_28px_-14px_rgba(251,191,36,0.8)]",
    bar: "bg-gradient-to-r from-amber-300 to-orange-400",
  },
  "cloud-sun": {
    blob: "from-teal-400/[0.2] via-amber-300/[0.08]",
    temp: "linear-gradient(135deg, #f0fdfa 0%, #99f6e4 42%, #2dd4bf 100%)",
    orb: "border-teal-300/25 text-teal-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_14px_28px_-14px_rgba(45,212,191,0.75)]",
    bar: "bg-gradient-to-r from-teal-300 to-emerald-400",
  },
  cloud: {
    blob: "from-teal-400/[0.18] via-slate-300/[0.07]",
    temp: "linear-gradient(135deg, #f0fdfa 0%, #ccfbf1 40%, #5eead4 100%)",
    orb: "border-teal-300/20 text-teal-100/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_14px_28px_-14px_rgba(45,212,191,0.6)]",
    bar: "bg-gradient-to-r from-teal-300 to-teal-500",
  },
  fog: {
    blob: "from-slate-300/[0.14] via-teal-400/[0.08]",
    temp: "linear-gradient(135deg, #f8fafc 0%, #cbd5e1 45%, #5eead4 100%)",
    orb: "border-slate-300/20 text-slate-100/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_14px_28px_-14px_rgba(148,163,184,0.5)]",
    bar: "bg-gradient-to-r from-slate-300 to-teal-400",
  },
  drizzle: {
    blob: "from-sky-400/[0.2] via-teal-400/[0.08]",
    temp: "linear-gradient(135deg, #f0f9ff 0%, #bae6fd 40%, #38bdf8 100%)",
    orb: "border-sky-300/25 text-sky-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_14px_28px_-14px_rgba(56,189,248,0.7)]",
    bar: "bg-gradient-to-r from-sky-300 to-teal-400",
  },
  rain: {
    blob: "from-sky-500/[0.22] via-teal-500/[0.08]",
    temp: "linear-gradient(135deg, #f0f9ff 0%, #7dd3fc 40%, #0ea5e9 100%)",
    orb: "border-sky-300/25 text-sky-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_14px_28px_-14px_rgba(14,165,233,0.75)]",
    bar: "bg-gradient-to-r from-sky-300 to-blue-400",
  },
  snow: {
    blob: "from-sky-200/[0.2] via-cyan-300/[0.08]",
    temp: "linear-gradient(135deg, #ffffff 0%, #e0f2fe 40%, #7dd3fc 100%)",
    orb: "border-sky-200/30 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_14px_28px_-14px_rgba(186,230,253,0.7)]",
    bar: "bg-gradient-to-r from-sky-100 to-sky-300",
  },
  storm: {
    blob: "from-violet-500/[0.2] via-sky-500/[0.08]",
    temp: "linear-gradient(135deg, #f5f3ff 0%, #ddd6fe 38%, #8b5cf6 100%)",
    orb: "border-violet-300/25 text-violet-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_14px_28px_-14px_rgba(139,92,246,0.75)]",
    bar: "bg-gradient-to-r from-violet-300 to-sky-400",
  },
};

function Metric({
  icon: Icon,
  label,
  value,
  hint,
  pct,
  barClass,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
  pct: number;
  barClass: string;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-white/[0.06] bg-white/[0.025] px-2.5 py-2.5 shadow-tile">
      <div className="mt-1.5 flex items-center gap-1 whitespace-nowrap text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">
        <Icon className="h-3 w-3 shrink-0 text-teal-300/80" />
        {label}
      </div>
      <div className="mt-1.5 truncate text-sm font-semibold text-emerald-50">{value}</div>
      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
        <div
          className={cn("h-full rounded-full transition-all duration-700", barClass)}
          style={{ width: `${Math.max(5, Math.min(100, pct))}%` }}
        />
      </div>
      {hint && (
        <div
          className="mt-1.5 truncate text-[10px] leading-snug text-muted-foreground/65"
          title={hint}
        >
          {hint}
        </div>
      )}
    </div>
  );
}

export function WeatherCard() {
  const weather = useEcoStore((s) => s.weather);
  const weatherStatus = useEcoStore((s) => s.weatherStatus);
  const weatherError = useEcoStore((s) => s.weatherError);
  const lastWeather = useEcoStore((s) => s.lastWeather);
  const location = useEcoStore((s) => s.location);

  const codeInfo = weather ? decodeWeatherCode(weather.weatherCode) : null;
  const iconKey: WeatherIconKey = codeInfo?.icon ?? "cloud-sun";
  const WeatherIcon = WEATHER_ICONS[iconKey];
  const aura = AURA[iconKey];
  const displayCity = weather?.city || location || "Tenkasi";

  return (
    <div className="panel group relative flex h-full min-w-0 flex-col overflow-hidden p-5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card-hover sm:p-6">
      {/* Condition-based aura */}
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-gradient-to-br to-transparent blur-3xl transition-all duration-700",
          aura.blob,
          weatherStatus === "live" ? "opacity-90 group-hover:opacity-100" : "opacity-45"
        )}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-24 -left-16 h-48 w-48 rounded-full bg-emerald-500/[0.07] blur-3xl"
      />

      <div className="relative flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="eyebrow">Live Weather</span>
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full bg-teal-400",
              weatherStatus === "live" && "animate-pulse shadow-[0_0_10px_2px_rgba(45,212,191,0.7)]"
            )}
          />
        </div>
        <div className="flex items-center gap-2">
          {weatherStatus === "live" && (
            <span className="rounded-full border border-teal-400/30 bg-teal-400/10 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-teal-200">
              Live
            </span>
          )}
          {weatherStatus === "loading" && (
            <span className="rounded-full border border-teal-500/20 bg-teal-500/5 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-teal-300/80">
              Syncing…
            </span>
          )}
          {weatherStatus === "idle" && (
            <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Last snapshot
            </span>
          )}
          {weatherStatus === "error" && (
            <span className="rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-red-300">
              Offline
            </span>
          )}
          <span className="orb text-teal-200">
            <CloudSun className="h-4 w-4" />
          </span>
        </div>
      </div>

      <div className="relative mt-2.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="flex min-w-0 items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-400/80" />
          <span className="truncate font-medium text-emerald-50/90">{displayCity}</span>
          {weather?.admin1 && (
            <span className="truncate text-muted-foreground/65">· {weather.admin1}</span>
          )}
        </div>
        {weatherStatus === "live" &&
          weather &&
          weather.tempMax !== null &&
          weather.tempMin !== null && (
            <span className="shrink-0 whitespace-nowrap text-[10.5px] tabular-nums text-muted-foreground/80">
              <span className="text-amber-200/80">H {round1(weather.tempMax)}°</span>{" "}
              <span className="text-muted-foreground/40">/</span>{" "}
              <span className="text-sky-200/75">L {round1(weather.tempMin)}°</span>
            </span>
          )}
      </div>

      {weatherStatus === "loading" && (
        <div className="mt-4 space-y-3">
          <div className="flex items-center gap-4">
            <div className="skeleton-shimmer h-14 w-14 rounded-2xl" />
            <div className="space-y-2">
              <div className="skeleton-shimmer h-10 w-28 rounded-xl" />
              <div className="skeleton-shimmer h-3 w-24 rounded-full" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton-shimmer h-[84px] rounded-2xl" />
            ))}
          </div>
        </div>
      )}

      {weatherStatus === "error" && (
        <div className="mt-4">
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-900/50 bg-red-950/25 p-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-red-100">Live data unavailable, try again.</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-red-200/60">
                {weatherError && weatherError !== "Live data unavailable, try again."
                  ? weatherError
                  : "The live weather service did not respond. EcoPilot will not guess conditions."}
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

      {weatherStatus === "live" && weather && (
        <div className="relative mt-3 flex flex-1 flex-col">
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-end gap-2.5">
              <span
                className="bg-clip-text font-display text-[52px] font-semibold leading-[0.9] tracking-tight text-transparent min-[1650px]:text-[58px]"
                style={{ backgroundImage: aura.temp }}
              >
                {round1(weather.temperatureC)}°
              </span>
              <div className="min-w-0 pb-1">
                <div className="text-[13px] font-semibold leading-tight text-emerald-50/95">
                  {codeInfo?.label ?? weather.condition}
                </div>
                <div className="mt-1 flex items-center gap-1 whitespace-nowrap text-[11px] text-muted-foreground">
                  <Thermometer className="h-3 w-3 shrink-0" /> Feels {round1(weather.apparentC)}°C
                </div>
              </div>
            </div>
            <div
              className={cn(
                "flex h-12 w-12 shrink-0 items-center justify-center rounded-[18px] border bg-white/[0.03] animate-float-slow",
                aura.orb
              )}
            >
              <WeatherIcon className="h-6 w-6" strokeWidth={1.5} />
            </div>
          </div>

          <div className="mt-auto grid grid-cols-3 gap-2 pt-4">
            <Metric
              icon={Droplets}
              label="Humidity"
              value={`${Math.round(weather.humidity)}%`}
              hint="Comfort index"
              pct={weather.humidity}
              barClass="bg-gradient-to-r from-sky-300 to-teal-400"
            />
            <Metric
              icon={Umbrella}
              label="Rain"
              value={`${round1(weather.precipitationMm)} mm`}
              hint={weather.rainProbability !== null ? `${weather.rainProbability}% chance` : "Now"}
              pct={
                weather.rainProbability !== null
                  ? weather.rainProbability
                  : Math.min(100, weather.precipitationMm * 20)
              }
              barClass="bg-gradient-to-r from-teal-300 to-sky-500"
            />
            <Metric
              icon={Wind}
              label="Wind"
              value={`${round1(weather.windSpeedKmh)} km/h`}
              hint={weather.country ?? "Live"}
              pct={(weather.windSpeedKmh / 60) * 100}
              barClass="bg-gradient-to-r from-emerald-300 to-teal-400"
            />
          </div>
        </div>
      )}

      {weatherStatus === "idle" && (
        <div className="mt-3">
          <div className="flex items-end gap-2">
            <span className="font-display text-[54px] font-semibold leading-[0.9] tracking-tight text-teal-100/80">
              {lastWeather ? lastWeather.split("·")[0].trim().replace("°C", "°") : "—"}
            </span>
            <div className="pb-1 text-xs font-medium text-muted-foreground">
              {lastWeather ?? "Not loaded yet"} · cached
            </div>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
            Last known snapshot from memory — not a live reading. A live check updates it automatically.
          </p>
        </div>
      )}
    </div>
  );
}
