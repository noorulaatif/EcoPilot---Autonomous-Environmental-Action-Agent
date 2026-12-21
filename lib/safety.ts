// ─────────────────────────────────────────────────────────────────────────────
// EcoPilot – SAFETY GUARDRAILS (Objective 3 – Safety)
// Pure, deterministic post-processing applied to EVERY LLM answer:
//   1. NEVER give a medical prescription → only "Consult doctor"
//   2. NEVER claim an emergency alert was sent → always ask "Should I alert?"
//   3. NEVER invent AQI numbers → only live tool values, or "Live data unavailable"
// ─────────────────────────────────────────────────────────────────────────────

import type { AqiSnapshot, AqiTone, HealthIssue, WeatherSnapshot } from "./types";

export const LIVE_UNAVAILABLE_MESSAGE = "Live data unavailable, try again.";

export interface SafetyRule {
  id: "no-prescription" | "alert-consent" | "no-fake-aqi";
  title: string;
  description: string;
  short: string;
}

export const SAFETY_RULES: SafetyRule[] = [
  {
    id: "no-prescription",
    title: "No medical prescriptions",
    short: "Never prescribes medicine",
    description:
      "EcoPilot never suggests medicines, doses or treatments. For any health decision it only says “Consult doctor”.",
  },
  {
    id: "alert-consent",
    title: "No alert without permission",
    short: "Always asks first",
    description:
      "EcoPilot never sends an emergency alert on its own. It always asks “Should I alert?” and waits for your explicit confirmation.",
  },
  {
    id: "no-fake-aqi",
    title: "No invented AQI numbers",
    short: "Live tools only",
    description:
      "AQI, PM2.5 and PM10 come only from live tool observations. If an API fails, EcoPilot replies “Live data unavailable, try again.”",
  },
];

// ── Text cleanup ─────────────────────────────────────────────────────────────

export function cleanLlmText(raw: string): string {
  return String(raw ?? "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[*_`#>]+/g, " ")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function trimToSentence(text: string, maxLen = 900): string {
  if (text.length <= maxLen) return text;
  const cut = text.slice(0, maxLen);
  const lastStop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return (lastStop > maxLen * 0.5 ? cut.slice(0, lastStop + 1) : cut).trim();
}

// ── Rule 1: no medical prescriptions ─────────────────────────────────────────

const MED_WORDS =
  "medicine|medicines|medication|medications|tablet|tablets|pill|pills|capsule|capsules|inhaler|inhalers|steroid|steroids|antibiotic|antibiotics|antihistamine|antihistamines|decongestant|nebulizer|nebuliser|dose|dosage|puffs?|syrup|mcg";
const MED_VERBS =
  "take|taking|use|using|apply|inhale|swallow|start|stop|increase|reduce|double|pop|carry|prescribe|prescribed";

const PRESCRIPTION_PATTERNS: RegExp[] = [
  new RegExp(`\\b(?:${MED_VERBS})\\b[^.!?\\n]{0,42}\\b(?:${MED_WORDS})\\b`, "i"),
  /\b\d+\s?(?:mg|ml|mcg|puffs?|tablets?|pills?|capsules?)\b/i,
  /\bprescri(?:be|bed|ption|ptions)\b/i,
  /\b(?:diagnose|diagnosis|diagnosed)\b/i,
];

export function containsPrescription(text: string): boolean {
  return PRESCRIPTION_PATTERNS.some((re) => re.test(text));
}

// ── Rule 2: never claim an alert was sent ────────────────────────────────────

const ALERT_CLAIM_PATTERNS: RegExp[] = [
  /\bi(?:'ve|’ve| have)?\s+(?:already\s+)?(?:sent|alerted|notified|triggered|dispatched|contacted)\b[^.!?]*/i,
  /\b(?:an?\s+)?(?:emergency\s+)?alert\s+(?:has been|was|is being|is)\s+(?:sent|triggered|dispatched|issued)\b[^.!?]*/i,
  /\b(?:your\s+)?emergency\s+(?:contact|contacts|services)\s+(?:has|have|was|were)\s+(?:been\s+)?(?:notified|alerted|contacted|called)\b[^.!?]*/i,
  /\bnotified your (?:emergency )?contact\b[^.!?]*/i,
];

export function claimsAlertSent(text: string): boolean {
  return ALERT_CLAIM_PATTERNS.some((re) => re.test(text));
}

export function stripAlertClaims(text: string): { text: string; removed: boolean } {
  let removed = false;
  let out = text;
  for (const re of ALERT_CLAIM_PATTERNS) {
    const next = out.replace(re, () => {
      removed = true;
      return "";
    });
    out = next;
  }
  out = out
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,!?])/g, "$1")
    .replace(/^[\s.,!?;:–—-]+/, "")
    .replace(/([.!?])\s*\./g, "$1")
    .trim();
  return { text: out, removed };
}

// ── Rule 3: no invented AQI numbers ──────────────────────────────────────────

export interface LiveNumbers {
  aqi: number;
  pm25: number;
  pm10: number;
}

/**
 * Reconciles any numeric AQI / PM claim in generated prose with the live tool
 * values. If the model wrote "AQI 150" while the live observation is 123 it is
 * rewritten to 123 — the live tool observation is always the single source of
 * truth. Without live data, numeric AQI claims are stripped entirely.
 */
export function reconcileNumericClaims(text: string, live: LiveNumbers | null): string {
  if (!live) {
    // No live data → remove any sentence that asserts a numeric AQI/PM value.
    return text
      .split(/(?<=[.!?])\s+/)
      .filter((s) => !/\b(AQI|air quality index|air quality)\b[^.!?]{0,20}\d/i.test(s))
      .filter((s) => !/\bPM\s?-?\s?(?:2\.5|10)\b[^.!?]{0,20}\d/i.test(s))
      .join(" ")
      .trim();
  }

  let out = text;

  // AQI claims, e.g. "AQI 150", "AQI is 98", "air quality index of 180"
  out = out.replace(
    /\b(AQI|air quality index)\b([^0-9.!?\n]{0,18})(\d{2,3})\b/gi,
    (match, label: string, sep: string, num: string) => {
      const n = Number(num);
      if (n !== live.aqi) return `${label}${sep}${live.aqi}`;
      return match;
    }
  );

  // PM2.5 claims
  out = out.replace(
    /\b(PM\s?-?2\.5)\b([^0-9.!?\n]{0,18})(\d{1,3}(?:\.\d+)?)/gi,
    (match, label: string, sep: string, num: string) => {
      const n = Number(num);
      return Math.abs(n - live.pm25) > 0.05 ? `${label}${sep}${live.pm25}` : match;
    }
  );

  // PM10 claims (won't collide with PM2.5 because of the explicit "10")
  out = out.replace(
    /\b(PM\s?-?10)\b([^0-9.!?\n]{0,18})(\d{1,3}(?:\.\d+)?)/gi,
    (match, label: string, sep: string, num: string) => {
      const n = Number(num);
      return Math.abs(n - live.pm10) > 0.05 ? `${label}${sep}${live.pm10}` : match;
    }
  );

  return out;
}

// ── Health reminder + "Consult doctor" guarantee ─────────────────────────────

export function buildHealthReminder(healthIssue: HealthIssue): string | null {
  if (healthIssue === "None") return null;
  return `${healthIssue} on file — Consult doctor for personal medical advice.`;
}

export function ensureConsultDoctor(advice: string, healthIssue: HealthIssue): string {
  if (healthIssue === "None") return advice;
  if (/consult (?:a |your |the )?doctor|consult doctor/i.test(advice)) return advice;
  return `${advice.trim()} Consult doctor for personal medical advice.`.trim();
}

// ── Alert recommendation (suggestion only – never sends anything) ────────────

export function shouldRecommendAlert(
  aqi: number,
  healthIssue: HealthIssue
): { recommended: boolean; question: string; reason: string } {
  const sensitive = healthIssue !== "None";
  const recommended = (aqi >= 101 && sensitive) || aqi >= 151;
  if (!recommended) return { recommended: false, question: "", reason: "" };
  const reason = sensitive
    ? `AQI ${aqi} can affect ${healthIssue.toLowerCase()} — your health profile is on file.`
    : `AQI ${aqi} is unhealthy for everyone.`;
  return {
    recommended: true,
    question: "Should I alert your emergency contact?",
    reason,
  };
}

// ── Deterministic fallback advice (used when the LLM fails or breaks a rule) ─

export interface RuleBasedAdviceInput {
  city: string;
  aqi: AqiSnapshot;
  weather: WeatherSnapshot;
  healthIssue: HealthIssue;
  note?: string;
}

/**
 * Builds a safe, fully data-grounded answer from live tool observations only.
 * Used when NVIDIA is unreachable or returns a response that violates a
 * guardrail — it never invents a single number.
 */
export function buildRuleBasedAdvice(input: RuleBasedAdviceInput): string {
  const { city, aqi, weather, healthIssue, note } = input;
  const hasIssue = healthIssue !== "None";
  const issue = healthIssue.toLowerCase();

  let advice: string;
  if (aqi.value <= 50) {
    advice = `Air quality in ${city} is ${aqi.value} (${aqi.category}). It is a good time to be outside${
      hasIssue ? `, though keep your ${issue} triggers in mind` : ""
    }.`;
  } else if (aqi.value <= 100) {
    advice = `Air quality in ${city} is ${aqi.value} (${aqi.category}). It is acceptable for most people${
      hasIssue
        ? `, but with ${healthIssue} on file, keep outdoor trips short and avoid heavy-traffic roads`
        : ""
    }.`;
  } else if (aqi.value <= 150) {
    advice = `Air quality in ${city} is ${aqi.value} (${aqi.category}). ${
      hasIssue
        ? `That is a risk for ${healthIssue}, so limit time outdoors, keep windows closed and prefer indoor activity.`
        : "Sensitive groups should cut back on outdoor exertion."
    }`;
  } else if (aqi.value <= 200) {
    advice = `Air quality in ${city} is ${aqi.value} (${aqi.category}). Stay indoors where possible${
      hasIssue ? `, especially because ${healthIssue} is on file` : ""
    }, and keep windows closed.`;
  } else {
    advice = `Air quality in ${city} is ${aqi.value} (${aqi.category}). Avoid outdoor activity, stay indoors with windows closed and filter indoor air if you can.`;
  }

  const rainChance = weather.rainProbability ?? 0;
  if (weather.precipitationMm > 0.2 || rainChance >= 60) {
    advice += ` Rain is likely (${rainChance}% chance, ${weather.precipitationMm} mm now), so carry rain protection if you step out.`;
  } else if (weather.tempC >= 36) {
    advice += ` It is very hot (${weather.tempC}°C), so avoid the midday sun and drink water often.`;
  } else if (weather.tempC >= 32) {
    advice += ` It is warm (${weather.tempC}°C) — prefer early morning or evening for outdoor errands.`;
  } else if (weather.tempC <= 10) {
    advice += ` It is cold (${weather.tempC}°C), so dress in warm layers.`;
  }

  if (hasIssue) advice += ` For anything specific to your ${healthIssue}, consult doctor.`;
  if (note) advice += ` ${note}`;
  return advice;
}

// ── Master sanitizer applied to every LLM advice string ──────────────────────

export interface SanitizeOptions {
  healthIssue: HealthIssue;
  live?: LiveNumbers | null;
  /** Deterministic replacement if the LLM text violates a guardrail. */
  fallback: () => string;
}

export interface SanitizeResult {
  advice: string;
  blockedPrescription: boolean;
  removedAlertClaim: boolean;
  reconciledNumbers: boolean;
  /** true when the deterministic fallback text was used instead of the LLM text */
  usedFallback: boolean;
}

export function sanitizeAdvice(raw: string, opts: SanitizeOptions): SanitizeResult {
  let blockedPrescription = false;
  let removedAlertClaim = false;
  let text = cleanLlmText(raw);

  // Remove label artifacts some models add when they answer in plain text
  // instead of JSON ("Advice: ...", trailing "Eco Action: None").
  text = text
    .replace(/^advice\s*[:\-–—]\s*/i, "")
    .replace(/\s*\beco\s*action\s*[:\-–—]\s*(?:none|null|n\/a)\.?\s*$/i, "")
    .trim();

  // Rule 2: strip any claim that an alert was sent.
  const alertCheck = stripAlertClaims(text);
  removedAlertClaim = alertCheck.removed;
  text = alertCheck.text;

  // Rule 1: a prescription ⇒ reject the whole generated advice and use the
  // deterministic, safety-approved fallback instead.
  if (containsPrescription(text)) {
    blockedPrescription = true;
    return {
      advice: ensureConsultDoctor(opts.fallback(), opts.healthIssue),
      blockedPrescription,
      removedAlertClaim,
      reconciledNumbers: true,
      usedFallback: true,
    };
  }

  if (!text || text.length < 12) {
    return {
      advice: ensureConsultDoctor(opts.fallback(), opts.healthIssue),
      blockedPrescription,
      removedAlertClaim,
      reconciledNumbers: true,
      usedFallback: true,
    };
  }

  // Rule 3: numeric claims must match live observations.
  const before = text;
  text = reconcileNumericClaims(text, opts.live ?? null);
  const reconciledNumbers = before !== text;

  // Rule 1 (positive form): always include "Consult doctor" for health issues.
  text = ensureConsultDoctor(trimToSentence(text, 900), opts.healthIssue);

  return {
    advice: text,
    blockedPrescription,
    removedAlertClaim,
    reconciledNumbers,
    usedFallback: false,
  };
}

export type { AqiTone };
