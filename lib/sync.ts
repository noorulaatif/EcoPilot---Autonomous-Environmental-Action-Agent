"use client";

/**
 * Client-side data sync helpers:
 *   • syncLiveData()   → POST /api/live  (populates the live AQI + Weather cards)
 *   • refreshApiStatus() → GET /api/status (sidebar API Status panel)
 * Neither of these calls NVIDIA — they use the free Open-Meteo tools only.
 */

import { useEcoStore } from "./store";
import type { AirQualityResult, ApiStatusPayload, WeatherResult } from "./types";

export const LIVE_UNAVAILABLE = "Live data unavailable, try again.";

let liveRequestSeq = 0;

export async function syncLiveData(): Promise<void> {
  const city = useEcoStore.getState().location.trim();
  if (!city) return;

  const seq = ++liveRequestSeq;
  useEcoStore.setState({
    aqiStatus: "loading",
    weatherStatus: "loading",
    aqiError: null,
    weatherError: null,
  });

  try {
    const res = await fetch("/api/live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ city }),
    });
    if (!res.ok) throw new Error(`Live endpoint returned HTTP ${res.status}`);
    const data = (await res.json()) as {
      city: string;
      weather: WeatherResult | null;
      aqi: AirQualityResult | null;
      errors?: { weather?: string; aqi?: string };
    };

    // Ignore stale responses (newer request started, or city changed mid-flight)
    if (seq !== liveRequestSeq) return;
    const cur = useEcoStore.getState();
    if (cur.location.trim().toLowerCase() !== city.toLowerCase()) return;

    if (data.aqi) cur.setAqiResult(data.aqi);
    else cur.setDataStatus("aqi", "error", data.errors?.aqi || LIVE_UNAVAILABLE);

    if (data.weather) cur.setWeatherResult(data.weather);
    else cur.setDataStatus("weather", "error", data.errors?.weather || LIVE_UNAVAILABLE);
  } catch {
    if (seq !== liveRequestSeq) return;
    const cur = useEcoStore.getState();
    cur.setDataStatus("aqi", "error", LIVE_UNAVAILABLE);
    cur.setDataStatus("weather", "error", LIVE_UNAVAILABLE);
  }
}

let statusInFlight = false;

export async function refreshApiStatus(): Promise<void> {
  if (statusInFlight) return;
  statusInFlight = true;
  useEcoStore.getState().setApiStatusLoading();
  try {
    const res = await fetch("/api/status", { cache: "no-store" });
    if (!res.ok) throw new Error(`Status endpoint returned HTTP ${res.status}`);
    const data = (await res.json()) as ApiStatusPayload;
    useEcoStore.getState().setApiStatus(data);
  } catch {
    useEcoStore.getState().setApiStatusError();
  } finally {
    statusInFlight = false;
  }
}
