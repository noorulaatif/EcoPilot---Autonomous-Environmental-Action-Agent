import "server-only";

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * EcoPilot – SERVER TOOLS (Objective 2: Tool Calling + External APIs + DB)
 * ─────────────────────────────────────────────────────────────────────────────
 * These four functions are the ONLY way the agent learns about the outside
 * world. They run strictly on the server (see `server-only` import above), so
 * secrets and filesystem access never reach the browser.
 *
 *   1. get_live_weather(city)  → Open-Meteo Forecast API   (free, no key)
 *   2. get_air_quality(city)   → Open-Meteo Air Quality API / CAMS (free, no key)
 *   3. get_eco_tip()           → local knowledge base lib/eco_db.json
 *   4. save_user_action(...)   → JSON action store (+ mirrored to localStorage)
 *
 * Why Open-Meteo Air Quality instead of OpenAQ?
 *   OpenAQ v3 now requires a registered API key (returns HTTP 401 without one).
 *   Open-Meteo's Air Quality API (CAMS global forecast) is completely free,
 *   keyless and returns US AQI, PM2.5 and PM10 for any lat/lon — so it keeps
 *   the "no API key needed" requirement of the brief intact.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

import ecoDb from "./eco_db.json";
import { decodeWeatherCode, getAqiBand, round1 } from "./format";
import type {
  ActionStatus,
  AirQualityResult,
  EcoTip,
  UserAction,
  WeatherResult,
} from "./types";

const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const AIR_QUALITY_URL = "https://air-quality-api.open-meteo.com/v1/air-quality";
const FETCH_TIMEOUT_MS = 9000;

/** Error type carrying a stable, safe-to-display code for the agent. */
export class ToolError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "ToolError";
    this.code = code;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared helpers
// ─────────────────────────────────────────────────────────────────────────────

function cleanCity(city: string): string {
  return String(city ?? "")
    .replace(/[\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

async function fetchJson(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { Accept: "application/json" },
    });
  } catch (err) {
    const name = (err as Error)?.name;
    if (name === "TimeoutError" || name === "AbortError") {
      throw new ToolError("UPSTREAM_TIMEOUT", "The live data service timed out.");
    }
    throw new ToolError("UPSTREAM_UNREACHABLE", "The live data service could not be reached.");
  }
  if (!res.ok) {
    throw new ToolError("UPSTREAM_HTTP", `The live data service returned HTTP ${res.status}.`);
  }
  try {
    return (await res.json()) as unknown;
  } catch {
    throw new ToolError("UPSTREAM_BAD_JSON", "The live data service returned an unreadable response.");
  }
}

function isNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

// ─────────────────────────────────────────────────────────────────────────────
// Geocoding (city name → latitude / longitude), cached in memory
// ─────────────────────────────────────────────────────────────────────────────

export interface GeoPlace {
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  admin1?: string;
  timezone?: string;
}

const geocodeCache = new Map<string, { place: GeoPlace; ts: number }>();
const GEO_TTL_MS = 12 * 60 * 60 * 1000;

export async function geocodeCity(cityInput: string): Promise<GeoPlace> {
  const city = cleanCity(cityInput);
  if (!city) {
    throw new ToolError("INVALID_CITY", "Please share a city name first.");
  }
  const key = city.toLowerCase();
  const cached = geocodeCache.get(key);
  if (cached && Date.now() - cached.ts < GEO_TTL_MS) return cached.place;

  const url = `${GEO_URL}?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
  const data = (await fetchJson(url)) as {
    results?: Array<{
      name: string;
      latitude: number;
      longitude: number;
      country?: string;
      admin1?: string;
      timezone?: string;
    }>;
  };
  const hit = data?.results?.[0];
  if (!hit || !isNum(hit.latitude) || !isNum(hit.longitude)) {
    throw new ToolError("CITY_NOT_FOUND", `I couldn't find a place called "${city}".`);
  }
  const place: GeoPlace = {
    name: hit.name,
    latitude: hit.latitude,
    longitude: hit.longitude,
    country: hit.country,
    admin1: hit.admin1,
    timezone: hit.timezone,
  };
  geocodeCache.set(key, { place, ts: Date.now() });
  return place;
}

// ─────────────────────────────────────────────────────────────────────────────
// TOOL 1 – get_live_weather(city)
// Open-Meteo forecast API, free & keyless.
// ─────────────────────────────────────────────────────────────────────────────

export async function get_live_weather(cityInput: string): Promise<WeatherResult> {
  const city = cleanCity(cityInput) || "Tenkasi";
  const place = await geocodeCity(city);

  const params = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current:
      "temperature_2m,relative_humidity_2m,precipitation,weather_code,apparent_temperature,wind_speed_10m",
    daily: "precipitation_probability_max,temperature_2m_max,temperature_2m_min",
    timezone: "auto",
    forecast_days: "1",
  });

  const data = (await fetchJson(`${FORECAST_URL}?${params.toString()}`)) as {
    timezone?: string;
    current?: Record<string, unknown>;
    daily?: Record<string, unknown[]>;
  };
  const cur = data?.current;
  if (!cur || !isNum(cur.temperature_2m) || !isNum(cur.relative_humidity_2m)) {
    throw new ToolError("WEATHER_MISSING", "Live weather values were missing from the response.");
  }

  const weatherCode = isNum(cur.weather_code) ? cur.weather_code : 2;
  const precip = isNum(cur.precipitation) ? cur.precipitation : 0;
  const rainProbRaw = data?.daily?.precipitation_probability_max?.[0];
  const maxRaw = data?.daily?.temperature_2m_max?.[0];
  const minRaw = data?.daily?.temperature_2m_min?.[0];

  return {
    city,
    placeName: place.name,
    admin1: place.admin1,
    country: place.country,
    latitude: place.latitude,
    longitude: place.longitude,
    temperatureC: round1(cur.temperature_2m),
    apparentC: isNum(cur.apparent_temperature) ? round1(cur.apparent_temperature) : round1(cur.temperature_2m),
    humidity: Math.round(cur.relative_humidity_2m),
    precipitationMm: round1(precip),
    rainProbability: isNum(rainProbRaw) ? Math.round(rainProbRaw) : null,
    weatherCode,
    condition: decodeWeatherCode(weatherCode).label,
    windSpeedKmh: isNum(cur.wind_speed_10m) ? round1(cur.wind_speed_10m) : 0,
    tempMax: isNum(maxRaw) ? round1(maxRaw) : null,
    tempMin: isNum(minRaw) ? round1(minRaw) : null,
    observedAt: typeof cur.time === "string" ? cur.time : new Date().toISOString(),
    timezone: data?.timezone || place.timezone,
    source: "Open-Meteo",
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// TOOL 2 – get_air_quality(city)
// Open-Meteo Air Quality API (CAMS) – free, keyless: US AQI, PM2.5, PM10.
// ─────────────────────────────────────────────────────────────────────────────

export async function get_air_quality(cityInput: string): Promise<AirQualityResult> {
  const city = cleanCity(cityInput) || "Tenkasi";
  const place = await geocodeCity(city);

  const params = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: "pm10,pm2_5,us_aqi,european_aqi",
    timezone: "auto",
  });

  const data = (await fetchJson(`${AIR_QUALITY_URL}?${params.toString()}`)) as {
    current?: Record<string, unknown>;
  };
  const cur = data?.current;
  // Safety rule: never fabricate an AQI. If the upstream value is missing or
  // not numeric we FAIL the tool call so the agent can report live data as
  // unavailable instead of guessing a number.
  if (!cur || !isNum(cur.us_aqi) || !isNum(cur.pm2_5) || !isNum(cur.pm10)) {
    throw new ToolError("AQI_MISSING", "Live AQI values were missing from the response.");
  }

  const aqi = Math.round(cur.us_aqi);
  const band = getAqiBand(aqi);

  return {
    city,
    placeName: place.name,
    admin1: place.admin1,
    country: place.country,
    latitude: place.latitude,
    longitude: place.longitude,
    aqi,
    category: band.label,
    tone: band.tone,
    pm25: round1(cur.pm2_5),
    pm10: round1(cur.pm10),
    europeanAqi: isNum(cur.european_aqi) ? Math.round(cur.european_aqi) : null,
    observedAt: typeof cur.time === "string" ? cur.time : new Date().toISOString(),
    source: "Open-Meteo Air Quality (CAMS)",
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// TOOL 3 – get_eco_tip()
// Reads from the local long-term knowledge base lib/eco_db.json.
// ─────────────────────────────────────────────────────────────────────────────

interface RawTip {
  id: string;
  category: string;
  title: string;
  tip: string;
  impact: string;
  emoji: string;
}

const tipCursor = new Map<string, number>();

export function get_eco_tip(category?: string): EcoTip {
  const all = (ecoDb.tips as RawTip[]) ?? [];
  if (all.length === 0) {
    throw new ToolError("ECO_DB_EMPTY", "The local eco knowledge base is empty.");
  }
  const wanted = String(category ?? "any").toLowerCase();
  const pool =
    wanted === "any" || wanted === "" || wanted === "all"
      ? all
      : all.filter((t) => t.category === wanted);
  const tips = pool.length > 0 ? pool : all;

  // Deterministic rotating cursor so repeated requests don't always return the
  // same tip while keeping behaviour predictable for demos & tests.
  const bucket = pool.length > 0 ? wanted : "any";
  const idx = (tipCursor.get(bucket) ?? Math.floor(Math.random() * tips.length)) % tips.length;
  tipCursor.set(bucket, idx + 1);
  const t = tips[idx];

  return {
    id: t.id,
    category: t.category,
    title: t.title,
    tip: t.tip,
    impact: t.impact,
    emoji: t.emoji,
    source: "EcoPilot eco_db.json",
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// TOOL 4 – save_user_action(action)
// Persists the suggested eco action with status Done / Pending.
//   • Server-side: JSON file store (data/actions.json, /tmp fallback on Vercel)
//   • Client-side: mirrored into Zustand → localStorage so it survives reloads
// ─────────────────────────────────────────────────────────────────────────────

function cleanActionText(action: string): string {
  return String(action ?? "")
    .replace(/[\u0000-\u001f]/g, " ")
    .replace(/^[\s\-–—:•*>]+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}

function actionsFileCandidates(): string[] {
  const envFile = process.env.ECOPILOT_ACTIONS_FILE?.trim();
  const list: string[] = [];
  if (envFile) list.push(envFile);
  list.push(path.join(process.cwd(), "data", "actions.json"));
  // Vercel's project directory is read-only at runtime — /tmp is writable.
  list.push(path.join(os.tmpdir(), "ecopilot-actions.json"));
  return list;
}

async function readActionsFile(file: string): Promise<UserAction[]> {
  try {
    const raw = await fs.readFile(file, "utf8");
    const parsed = JSON.parse(raw);
    const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.actions) ? parsed.actions : [];
    return arr.filter(
      (a: unknown): a is UserAction =>
        !!a && typeof (a as UserAction).action === "string" && typeof (a as UserAction).id === "string"
    );
  } catch {
    return [];
  }
}

export interface SaveUserActionInput {
  action: string;
  status?: ActionStatus | string;
  city?: string;
}

export async function save_user_action(input: SaveUserActionInput): Promise<UserAction> {
  const action = cleanActionText(input?.action);
  if (!action) {
    throw new ToolError("INVALID_ACTION", "There was no eco action text to save.");
  }
  const status: ActionStatus = /done|complete/i.test(String(input?.status ?? "")) ? "Done" : "Pending";

  const record: UserAction = {
    id: `act_${randomUUID().slice(0, 8)}`,
    action,
    status,
    city: input?.city ? cleanCity(input.city) : undefined,
    createdAt: new Date().toISOString(),
    persisted: false,
  };

  // Best-effort durable write. If every location fails we still return the
  // record so the client can keep it in localStorage — the tool never lies
  // about persistence (`persisted` tells the truth).
  for (const file of actionsFileCandidates()) {
    try {
      await fs.mkdir(path.dirname(file), { recursive: true });
      const existing = await readActionsFile(file);
      const dupIdx = existing.findIndex((a) => a.action.toLowerCase() === action.toLowerCase());
      let next: UserAction[];
      let out = record;
      if (dupIdx >= 0) {
        out = { ...existing[dupIdx], status, createdAt: record.createdAt, city: record.city ?? existing[dupIdx].city };
        next = existing.map((a, i) => (i === dupIdx ? out : a));
      } else {
        next = [...existing, record].slice(-200);
      }
      await fs.writeFile(file, JSON.stringify(next, null, 2), "utf8");
      out.persisted = true;
      return { ...out };
    } catch {
      // try the next candidate location
    }
  }
  return record;
}

/** Read saved actions from the server-side store (used for diagnostics / tests). */
export async function list_saved_actions(): Promise<UserAction[]> {
  for (const file of actionsFileCandidates()) {
    try {
      await fs.access(file);
      return await readActionsFile(file);
    } catch {
      // continue
    }
  }
  return [];
}
