// ─────────────────────────────────────────────────────────────────────────────
// EcoPilot – deterministic understanding helpers used by the ReAct agent:
// intent classification, language detection, memory extraction (health issue,
// name, city) and eco-action command parsing.
// Kept pure (no server-only imports) so it is easy to reason about and test.
// ─────────────────────────────────────────────────────────────────────────────

import type { ActionStatus, HealthIssue } from "./types";
import { titleCase } from "./format";

export type Intent = "go_outside" | "check_city" | "water_tip" | "save_action" | "alert" | "general";

export const INTENT_LABELS: Record<Intent, string> = {
  go_outside: "Outdoor safety check",
  check_city: "Live city check",
  water_tip: "Water-saving tip",
  save_action: "Save eco action",
  alert: "Emergency alert permission check",
  general: "General question",
};

// ── Intent detection ─────────────────────────────────────────────────────────

const ALERT_RE =
  /\b(emergency alert|send (?:an? )?alert|alert my|send alert|trigger (?:an? )?alert|notify my (?:emergency )?contact|call (?:an )?ambulance|sos)\b|^yes[,.! ]+alert\b/i;

const SAVE_RES: RegExp[] = [
  /\b(?:save|add|log|track)\b[^.!?]{0,24}\baction\b/i,
  /^save (?:this|it)(?: for later)?\b/i,
  /\bsave (?:this|it) for later\b/i,
  /\bmark\b[^.!?]{0,32}\b(?:as )?(?:done|pending|complete|completed)\b/i,
  /\b(?:i )?(?:completed|finished|did) (?:it|this|that|the action)\b/i,
  /^done[!. ]*$/i,
];

const WATER_TIP_RE =
  /\b(water[- ]?sav\w*|save water|water tip|eco[- ]?tip|eco[- ]?friendly tip|sustainability tip|green tip|environmental tip|give (?:me )?(?:a |an |one )?(?:water|eco|green|sustainab\w*)? ?tip|show (?:me )?(?:a |an )?(?:water|eco)? ?tip)\b/i;

const GO_OUTSIDE_RE =
  /\b(go outside|going outside|go out|step out|outside now|outside today|veliya|velila|pogalama|pogalaama|should i go|can i go|walk|jog|run outside|cycling|cycle to|commute|morning walk|evening walk|play outside|outdoor)\b|வெளியே/;

const CHECK_CITY_RE =
  /\b(check my city|check (?:the )?city|city now|aqi|air quality|pollution|smog|weather|temperature|humidity|rain|forecast|how(?:'s| is) the air|live data)\b|செக்/;

/** Ordered priority: alert → save action → water tip → outdoor → city check → general. */
export function detectIntent(raw: string): Intent {
  const t = String(raw ?? "").toLowerCase();
  if (ALERT_RE.test(t)) return "alert";
  if (SAVE_RES.some((re) => re.test(t))) return "save_action";
  if (WATER_TIP_RE.test(t)) return "water_tip";
  if (GO_OUTSIDE_RE.test(t)) return "go_outside";
  if (CHECK_CITY_RE.test(t)) return "check_city";
  return "general";
}

// ── Language / style detection ───────────────────────────────────────────────

export type ReplyStyle = "English" | "Tanglish" | "Tamil";

const TANGLISH_RE =
  /\b(veliya|velila|pogalama|pogalaama|inniki|innaiki|iruku|irukku|enakku|epdi|eppadi|eppo|yeppo|illa|illai|ilai|romba|konjam|seri|vanakkam|nalla|saapten|poganum|polaam|polama|panren|pannu|irundha|iruntha|enga|eppo|yen|yaen|mudiyala|kashtama)\b/i;

export function detectReplyStyle(raw: string): ReplyStyle {
  const t = String(raw ?? "");
  if (/[\u0B80-\u0BFF]/.test(t)) return "Tamil";
  if (TANGLISH_RE.test(t)) return "Tanglish";
  return "English";
}

// ── Long-term memory extraction ──────────────────────────────────────────────

/**
 * If the user mentions a health condition once, it is remembered forever in
 * state.health_issue (persisted to localStorage) and re-sent with every
 * request so the agent always gives health-aware warnings.
 */
export function extractHealthIssue(
  raw: string,
  current: HealthIssue
): { value: HealthIssue; changed: boolean; explicit: boolean } {
  const t = String(raw ?? "").toLowerCase();

  const asthmaIdx = t.search(/\basthma\b|\basthmatic\b|\bwheez\w*/);
  const allergyIdx = t.search(/\ballerg(?:y|ies|ic)\b|\brhinitis\b|\bhay ?fever\b/);

  const negated = (idx: number, len: number): boolean => {
    if (idx < 0) return false;
    const before = t.slice(Math.max(0, idx - 32), idx);
    const after = t.slice(idx + len, idx + len + 16);
    const negBefore = /\b(?:no|not|don'?t|do not|doesn'?t|without|never|free of|no longer|cured of|recovered from)\b/.test(
      before
    );
    // Tanglish negation comes AFTER the noun: "asthma illa", "allergy illai"
    const negAfter = /\b(?:illa|illai|ilai|kidaiyathu|illada)\b/.test(after) || /^\s*not\b/.test(after);
    return negBefore || negAfter;
  };

  const positiveAsthma = asthmaIdx >= 0 && !negated(asthmaIdx, 6);
  const positiveAllergy = allergyIdx >= 0 && !negated(allergyIdx, 7);

  if (positiveAsthma) {
    return { value: "Asthma", changed: current !== "Asthma", explicit: true };
  }
  if (positiveAllergy) {
    return { value: "Allergy", changed: current !== "Allergy", explicit: true };
  }

  const explicitNone =
    /\b(?:no health (?:issue|problem|condition)|no asthma(?: or allergy)?|no allerg(?:y|ies)|i(?:'m| am) healthy|health(?: issue)? (?:is )?none|none of (?:these|them))\b/.test(
      t
    ) || /\b(?:don'?t|do not|doesn'?t) have (?:any )?(?:asthma|allerg)/.test(t);
  if (explicitNone) {
    return { value: "None", changed: current !== "None", explicit: true };
  }
  return { value: current, changed: false, explicit: false };
}

export function extractName(raw: string): string | null {
  const m = String(raw ?? "").match(/\b(?:my name is|call me)\s+([A-Za-z][a-zA-Z.'-]{1,24})/i);
  if (!m) return null;
  return titleCase(m[1].replace(/[.'-]+$/g, ""));
}

const CITY_STOPWORDS = new Set(
  [
    "the",
    "this",
    "that",
    "today",
    "tomorrow",
    "yesterday",
    "morning",
    "evening",
    "afternoon",
    "night",
    "now",
    "here",
    "there",
    "india",
    "home",
    "outside",
    "la",
    "na",
    "ku",
    "ai",
    "ola",
    "yoga",
    "tamil",
    "english",
    "hurry",
    "general",
    "particular",
    "town",
    "city",
    "village",
    "total",
    "future",
    "minutes",
  ].map((s) => s.toLowerCase())
);

/** Extracts candidate city names mentioned by the user. Validation against the
 *  geocoder happens in the agent before the location is changed. */
export function extractCityCandidates(raw: string): string[] {
  const text = String(raw ?? "").replace(/\s+/g, " ").trim();
  const found: string[] = [];
  const push = (value: string | undefined | null) => {
    if (!value) return;
    const cleaned = value
      .replace(/[.,!?;:]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (cleaned.length < 3 || cleaned.length > 40) return;
    const lower = cleaned.toLowerCase();
    if (CITY_STOPWORDS.has(lower)) return;
    if (!found.some((f) => f.toLowerCase() === lower)) found.push(cleaned);
  };

  // "my city is X"
  const cityIs = text.match(/\bmy city(?:\s+is|\s+name is)?\s*[:\-]?\s*([A-Za-z][A-Za-z.'-]{2,}(?:\s+[A-Za-z][A-Za-z.'-]{2,}){0,2})/i);
  if (cityIs) {
    const words = cityIs[1].split(/\s+/);
    push(words.slice(0, 2).join(" "));
    push(words[0]);
  }
  // "I live in X", "staying in X", "based in X"
  const liveIn = text.match(
    /\b(?:i(?:'m| am)?\s+(?:live|living|staying|located|based)|live|living|staying|located|based)\s+(?:in\s+)?([A-Z][a-zA-Z.'-]{2,}(?:\s+[A-Z][a-zA-Z.'-]{2,})?)/i
  );
  if (liveIn) {
    const words = liveIn[1].split(/\s+/);
    push(words.slice(0, 2).join(" "));
    push(words[0]);
  }
  // "in Chennai" (capitalised to avoid "in the morning")
  const inCity = text.match(/\bin\s+([A-Z][a-zA-Z.'-]{2,}(?:\s+[A-Z][a-zA-Z.'-]{2,})?)/);
  if (inCity) {
    const words = inCity[1].split(/\s+/);
    push(words.slice(0, 2).join(" "));
    push(words[0]);
  }
  // "from Madurai"
  const fromCity = text.match(/\bfrom\s+([A-Z][a-zA-Z.'-]{2,})/);
  if (fromCity) push(fromCity[1]);
  // Tanglish locative: "Tenkasi la inniki veliya pogalama"
  const laCity = text.match(/\b([A-Za-z][A-Za-z.'-]{2,})\s+la\b/i);
  if (laCity) push(titleCase(laCity[1]));

  return found.filter((c) => !CITY_STOPWORDS.has(c.toLowerCase())).slice(0, 5);
}

// ── Save-action command parsing ──────────────────────────────────────────────

function cleanActionText(action: string): string {
  return String(action ?? "")
    .replace(/[\u0000-\u001f]/g, " ")
    .replace(/^[\s\-–—:•*>]+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}

/**
 * Understands commands like:
 *   "Save this action: Plant a tree"       → { action: "Plant a tree", status: "Pending" }
 *   "Mark as done: Plant a tree"           → { action: "Plant a tree", status: "Done" }
 *   "I completed it"                       → { action: <last suggested>, status: "Done" }
 *   "save this"                            → { action: <last suggested>, status: "Pending" }
 */
export function parseSaveCommand(
  raw: string,
  lastSuggested: string | null | undefined
): { action: string | null; status: ActionStatus } {
  const text = String(raw ?? "").trim();
  const fallbackAction = lastSuggested ? cleanActionText(lastSuggested) : null;

  let m = text.match(/\b(?:save|add|log|track)\s+(?:this\s+|the\s+|an?\s+)?action\s*[:\-–—]\s*(.+)$/i);
  if (m?.[1]?.trim()) {
    return { action: cleanActionText(m[1]), status: "Pending" };
  }

  m = text.match(/\bmark\b[^:]*\b(?:as\s+)?(done|pending|complete|completed)\b\s*[:\-–—]?\s*(.*)$/i);
  if (m) {
    const status: ActionStatus = /done|complete/i.test(m[1]) ? "Done" : "Pending";
    const rest = cleanActionText(m[2] ?? "");
    return { action: rest || fallbackAction, status };
  }

  m = text.match(/^(?:i\s+)?(?:have\s+)?(?:completed|finished|did(?:\s+it)?)\b\s*[:\-–—]?\s*(.*)$/i);
  if (m) {
    const rest = cleanActionText(m[1] ?? "");
    return { action: rest || fallbackAction, status: "Done" };
  }

  m = text.match(/^done\b\s*[:\-–—]?\s*(.*)$/i);
  if (m) {
    const rest = cleanActionText(m[1] ?? "");
    return { action: rest || fallbackAction, status: "Done" };
  }

  if (/\bsave\b/i.test(text)) {
    const mm = text.match(/\bsave\b[^:]{0,24}[:\-–—]\s*(.+)$/i);
    if (mm?.[1] && !/\baction\b/i.test(mm[1])) {
      return { action: cleanActionText(mm[1]), status: "Pending" };
    }
    return { action: fallbackAction, status: "Pending" };
  }

  return { action: fallbackAction, status: "Pending" };
}

export function truncate(text: string, max = 160): string {
  const t = String(text ?? "").replace(/\s+/g, " ").trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
}
