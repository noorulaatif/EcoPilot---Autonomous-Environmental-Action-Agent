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

function Metric({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-white/[0.05] bg-white/[0.025] px-2.5 py-2">
      <div className="flex items-center gap-1 whitespace-nowrap text-[9.5px] font-medium uppercase tracking-wide text-muted-foreground">
        <Icon className="h-3 w-3 shrink-0 text-teal-300/80" />
        {label}
      </div>
      <div className="mt-1 text-sm font-semibold text-emerald-50">{value}</div>
      {hint && (
        <div className="text-[10px] leading-snug text-muted-foreground/70">{hint}</div>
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
  const WeatherIcon = codeInfo ? WEATHER_ICONS[codeInfo.icon] : CloudSun;
  const displayCity = weather?.city || location || "Tenkasi";

  return (
    <div className="panel group relative h-full overflow-hidden p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-teal-800/50">
      <div className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full bg-gradient-to-br from-teal-400/[0.14] to-transparent blur-2xl transition-opacity duration-500 group-hover:opacity-100" />

      <div className="relative flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="eyebrow">Live Weather</span>
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full bg-teal-400",
              weatherStatus === "live" && "animate-pulse"
            )}
          />
        </div>
        <div className="flex items-center gap-2">
          {weatherStatus === "live" && (
            <span className="rounded-full border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-teal-300">
              Live
            </span>
          )}
          {weatherStatus === "loading" && (
            <span className="rounded-full border border-teal-500/20 bg-teal-500/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-teal-300/80">
              Syncing…
            </span>
          )}
          {weatherStatus === "idle" && (
            <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Last snapshot
            </span>
          )}
          {weatherStatus === "error" && (
            <span className="rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-red-300">
              Offline
            </span>
          )}
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.03] text-teal-300/80">
            <CloudSun className="h-4 w-4" />
          </span>
        </div>
      </div>

      <div className="relative mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="flex min-w-0 items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-400/80" />
          <span className="truncate font-medium text-emerald-50/90">{displayCity}</span>
          {weather?.admin1 && (
            <span className="truncate text-muted-foreground/70">· {weather.admin1}</span>
          )}
        </div>
        {weatherStatus === "live" &&
          weather &&
          weather.tempMax !== null &&
          weather.tempMin !== null && (
            <span className="shrink-0 whitespace-nowrap text-[11px] tabular-nums text-muted-foreground/80">
              H {round1(weather.tempMax)}°{" "}
              <span className="text-muted-foreground/40">/</span> L {round1(weather.tempMin)}°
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
              <div key={i} className="skeleton-shimmer h-14 rounded-xl" />
            ))}
          </div>
        </div>
      )}

      {weatherStatus === "error" && (
        <div className="mt-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-red-900/50 bg-red-950/25 p-3">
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
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-medium text-emerald-100 transition-colors hover:border-emerald-700/60 hover:bg-emerald-900/30"
          >
            <RefreshCw className="h-3 w-3" /> Retry live check
          </button>
        </div>
      )}

      {weatherStatus === "live" && weather && (
        <div className="mt-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-end gap-2.5">
              <span className="font-display text-[42px] font-semibold leading-none tracking-tight text-teal-200">
                {round1(weather.temperatureC)}°
              </span>
              <div className="min-w-0 pb-0.5">
                <div className="truncate text-xs font-medium text-emerald-50/90">
                  {codeInfo?.label ?? weather.condition}
                </div>
                <div className="mt-0.5 flex items-center gap-1 whitespace-nowrap text-[11px] text-muted-foreground">
                  <Thermometer className="h-3 w-3 shrink-0" /> Feels {round1(weather.apparentC)}°C
                </div>
              </div>
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-teal-500/20 bg-gradient-to-br from-teal-500/15 to-emerald-500/5 text-teal-200 shadow-inner-top">
              <WeatherIcon className="h-6 w-6" strokeWidth={1.6} />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <Metric
              icon={Droplets}
              label="Humidity"
              value={`${Math.round(weather.humidity)}%`}
              hint="Relative"
            />
            <Metric
              icon={Umbrella}
              label="Rain"
              value={`${round1(weather.precipitationMm)} mm`}
              hint={weather.rainProbability !== null ? `${weather.rainProbability}% chance` : "Now"}
            />
            <Metric
              icon={Wind}
              label="Wind"
              value={`${round1(weather.windSpeedKmh)} km/h`}
              hint={weather.country ?? "Live"}
            />
          </div>
        </div>
      )}

      {weatherStatus === "idle" && (
        <div className="mt-2">
          <div className="flex items-end gap-2">
            <span className="font-display text-5xl font-semibold leading-none tracking-tight text-teal-100/80">
              {lastWeather ? lastWeather.split("·")[0].trim().replace("°C", "°") : "—"}
            </span>
            <div className="pb-0.5 text-xs font-medium text-muted-foreground">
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
