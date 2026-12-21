import { NextResponse } from "next/server";

import { checkNvidiaStatus } from "@/lib/nvidia";
import type { ApiStatusPayload } from "@/lib/types";

/**
 * GET /api/status
 * ─────────────────────────────────────────────────────────────────────────────
 * Live connectivity probe for the sidebar "API Status" panel:
 *   • NVIDIA         – validates the server-side key against GET /v1/models and
 *                      reports which model is actually active (requested model
 *                      or automatic fallback). The key itself is NEVER returned.
 *   • Open-Meteo     – lightweight forecast ping
 *   • Air Quality    – lightweight Open-Meteo Air Quality ping
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PING_LAT = 8.96003;
const PING_LON = 77.31525;

async function ping(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(7000),
      headers: { Accept: "application/json" },
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function GET() {
  const [nvidia, openMeteo, airQuality] = await Promise.all([
    checkNvidiaStatus(),
    ping(
      `https://api.open-meteo.com/v1/forecast?latitude=${PING_LAT}&longitude=${PING_LON}&current=temperature_2m`
    ),
    ping(
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${PING_LAT}&longitude=${PING_LON}&current=us_aqi`
    ),
  ]);

  const payload: ApiStatusPayload = {
    nvidia,
    openMeteo: { connected: openMeteo },
    airQuality: { connected: airQuality },
    checkedAt: Date.now(),
  };

  return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
}
