import { NextRequest, NextResponse } from "next/server";

import { ToolError, get_air_quality, get_live_weather } from "@/lib/tools";
import type { AirQualityResult, WeatherResult } from "@/lib/types";

/**
 * POST /api/live  { city }   (also GET /api/live?city=Tenkasi)
 * ─────────────────────────────────────────────────────────────────────────────
 * Powers the live dashboard cards (AQI + Weather) on load and whenever the city
 * changes. Calls the exact same server tools the agent uses — without spending
 * any NVIDIA tokens. Errors are reported per-tool; NO fallback or made-up
 * numbers are ever returned here.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function cleanCity(value: unknown): string {
  return String(value ?? "")
    .replace(/[\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

async function handle(cityInput: unknown) {
  const city = cleanCity(cityInput);
  if (!city) {
    return NextResponse.json({ error: "City is required." }, { status: 400 });
  }

  const [weatherRes, aqiRes] = await Promise.allSettled([
    get_live_weather(city),
    get_air_quality(city),
  ]);

  const weather: WeatherResult | null =
    weatherRes.status === "fulfilled" ? weatherRes.value : null;
  const aqi: AirQualityResult | null = aqiRes.status === "fulfilled" ? aqiRes.value : null;

  const errors: { weather?: string; aqi?: string } = {};
  if (weatherRes.status === "rejected") {
    const e = weatherRes.reason as ToolError;
    errors.weather = e?.message || "Live weather unavailable.";
  }
  if (aqiRes.status === "rejected") {
    const e = aqiRes.reason as ToolError;
    errors.aqi = e?.message || "Live air quality unavailable.";
  }

  return NextResponse.json(
    { city, weather, aqi, errors, fetchedAt: Date.now() },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const city = (raw as { city?: unknown } | null)?.city;
  return handle(city);
}

export async function GET(req: NextRequest) {
  return handle(req.nextUrl.searchParams.get("city"));
}
