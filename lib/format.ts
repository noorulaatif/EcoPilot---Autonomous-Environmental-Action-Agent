// Pure, client-safe formatting helpers (no secrets, no server-only imports).

import type { AqiTone, WeatherResult } from "./types";

export interface AqiBand {
  label: string;
  tone: AqiTone;
  short: string;
  advice: string;
}

/**
 * US EPA AQI bands.
 * Card colour rule (per brief): Green / Yellow / Red.
 *   0–50   → green  (Good)
 *   51–100 → yellow (Moderate)
 *   101+   → red    (Unhealthy for Sensitive Groups and above)
 */
export function getAqiBand(aqi: number): AqiBand {
  if (aqi <= 50) {
    return {
      label: "Good",
      short: "Good",
      tone: "green",
      advice: "Air quality is clean — outdoor activity is safe for everyone.",
    };
  }
  if (aqi <= 100) {
    return {
      label: "Moderate",
      short: "Moderate",
      tone: "yellow",
      advice: "Air quality is acceptable; unusually sensitive people may notice mild effects.",
    };
  }
  if (aqi <= 150) {
    return {
      label: "Unhealthy for Sensitive Groups",
      short: "Sensitive risk",
      tone: "red",
      advice: "People with asthma or allergies should limit prolonged outdoor activity.",
    };
  }
  if (aqi <= 200) {
    return {
      label: "Unhealthy",
      short: "Unhealthy",
      tone: "red",
      advice: "Everyone should reduce outdoor exertion; sensitive groups should stay indoors.",
    };
  }
  if (aqi <= 300) {
    return {
      label: "Very Unhealthy",
      short: "Very unhealthy",
      tone: "red",
      advice: "Health alert — avoid outdoor activity and keep windows closed.",
    };
  }
  return {
    label: "Hazardous",
    short: "Hazardous",
    tone: "red",
    advice: "Emergency conditions — remain indoors and filter indoor air if possible.",
  };
}

export type WeatherIconKey =
  | "sun"
  | "cloud-sun"
  | "cloud"
  | "fog"
  | "drizzle"
  | "rain"
  | "snow"
  | "storm";

export interface WeatherCodeInfo {
  label: string;
  icon: WeatherIconKey;
}

/** WMO weather interpretation codes used by Open-Meteo. */
export function decodeWeatherCode(code: number): WeatherCodeInfo {
  switch (code) {
    case 0:
      return { label: "Clear sky", icon: "sun" };
    case 1:
      return { label: "Mainly clear", icon: "sun" };
    case 2:
      return { label: "Partly cloudy", icon: "cloud-sun" };
    case 3:
      return { label: "Overcast", icon: "cloud" };
    case 45:
    case 48:
      return { label: "Foggy", icon: "fog" };
    case 51:
    case 53:
    case 55:
    case 56:
    case 57:
      return { label: "Drizzle", icon: "drizzle" };
    case 61:
    case 63:
    case 65:
    case 66:
    case 67:
      return { label: "Rain", icon: "rain" };
    case 71:
    case 73:
    case 75:
    case 77:
      return { label: "Snow", icon: "snow" };
    case 80:
    case 81:
    case 82:
      return { label: "Rain showers", icon: "rain" };
    case 85:
    case 86:
      return { label: "Snow showers", icon: "snow" };
    case 95:
    case 96:
    case 99:
      return { label: "Thunderstorm", icon: "storm" };
    default:
      return { label: "Cloudy", icon: "cloud" };
  }
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Compact weather string stored in state.lastWeather, e.g. "30.3°C · 52% RH" */
export function formatWeatherShort(w: WeatherResult): string {
  return `${round1(w.temperatureC)}°C · ${Math.round(w.humidity)}% RH`;
}

export function formatWeatherLine(w: {
  tempC: number;
  humidity: number;
  precipitationMm: number;
  condition?: string;
}): string {
  return `${round1(w.tempC)}°C, ${Math.round(w.humidity)}% humidity, ${round1(w.precipitationMm)} mm rain`;
}

export function formatAqiToneText(tone: AqiTone): string {
  return tone === "green" ? "emerald" : tone === "yellow" ? "amber" : "red";
}

export function formatClock(ts: number | string | null | undefined): string {
  if (!ts) return "";
  const d = typeof ts === "number" ? new Date(ts) : new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function timeAgoLabel(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const diffMin = Math.round((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin} min ago`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return d.toLocaleDateString();
}

/** Client-safe id generator. */
export function makeId(prefix = "id"): string {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
      return `${prefix}_${crypto.randomUUID()}`;
    }
  } catch {
    // ignore
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function titleCase(s: string): string {
  return s
    .trim()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(" ");
}
