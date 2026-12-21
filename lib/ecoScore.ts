// Eco Score – a transparent 0–100 index computed on the client from live data
// and the user's completed actions. No hidden magic: three weighted factors.

export type EcoScoreTone = "emerald" | "lime" | "amber" | "orange" | "red";

export interface EcoScoreFactor {
  key: "air" | "comfort" | "actions";
  label: string;
  score: number; // 0–100
  weight: number;
  note: string;
}

export interface EcoScoreResult {
  score: number;
  label: string;
  tone: EcoScoreTone;
  factors: EcoScoreFactor[];
}

export interface EcoScoreInput {
  aqi: number | null;
  tempC?: number | null;
  humidity?: number | null;
  rainMm?: number | null;
  doneActions: number;
}

function airScore(aqi: number | null): { score: number; note: string } {
  if (aqi === null || !Number.isFinite(aqi)) return { score: 60, note: "AQI not loaded" };
  if (aqi <= 50) return { score: 100, note: `AQI ${aqi} · Good` };
  if (aqi <= 100) return { score: 78, note: `AQI ${aqi} · Moderate` };
  if (aqi <= 150) return { score: 52, note: `AQI ${aqi} · Sensitive risk` };
  if (aqi <= 200) return { score: 28, note: `AQI ${aqi} · Unhealthy` };
  if (aqi <= 300) return { score: 12, note: `AQI ${aqi} · Very unhealthy` };
  return { score: 4, note: `AQI ${aqi} · Hazardous` };
}

function comfortScore(
  tempC: number | null | undefined,
  humidity: number | null | undefined,
  rainMm: number | null | undefined
): { score: number; note: string } {
  if (tempC === null || tempC === undefined || !Number.isFinite(tempC)) {
    return { score: 75, note: "Weather not loaded" };
  }
  let score = 100;
  if (tempC > 38) score -= 40;
  else if (tempC > 35) score -= 25;
  else if (tempC > 32) score -= 12;
  else if (tempC < 8) score -= 15;
  if (typeof humidity === "number" && humidity > 80) score -= 10;
  if (typeof rainMm === "number" && rainMm > 7.5) score -= 12;
  score = Math.max(25, Math.min(100, score));
  return { score, note: `${Math.round(tempC * 10) / 10}°C · ${Math.round(humidity ?? 0)}%` };
}

function actionScore(doneActions: number): { score: number; note: string } {
  const score = Math.min(100, 40 + Math.max(0, doneActions) * 20);
  return {
    score,
    note: doneActions > 0 ? `${doneActions} action${doneActions > 1 ? "s" : ""} completed` : "No actions completed yet",
  };
}

export function computeEcoScore(input: EcoScoreInput): EcoScoreResult {
  const air = airScore(input.aqi);
  const comfort = comfortScore(input.tempC, input.humidity, input.rainMm);
  const actions = actionScore(input.doneActions);

  const factors: EcoScoreFactor[] = [
    { key: "air", label: "Air quality", score: air.score, weight: 0.55, note: air.note },
    { key: "comfort", label: "Weather comfort", score: comfort.score, weight: 0.25, note: comfort.note },
    { key: "actions", label: "Your actions", score: actions.score, weight: 0.2, note: actions.note },
  ];

  const raw = air.score * 0.55 + comfort.score * 0.25 + actions.score * 0.2;
  const score = Math.max(0, Math.min(100, Math.round(raw)));

  let label: string;
  let tone: EcoScoreTone;
  if (score >= 80) {
    label = "Excellent";
    tone = "emerald";
  } else if (score >= 65) {
    label = "Good";
    tone = "lime";
  } else if (score >= 50) {
    label = "Moderate";
    tone = "amber";
  } else if (score >= 35) {
    label = "Poor";
    tone = "orange";
  } else {
    label = "Critical";
    tone = "red";
  }

  return { score, label, tone, factors };
}
