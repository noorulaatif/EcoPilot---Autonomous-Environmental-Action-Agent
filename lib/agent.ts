import "server-only";

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * EcoPilot – AGENT RUNTIME (manual ReAct loop: Thought → Action → Observation)
 * ─────────────────────────────────────────────────────────────────────────────
 * Pipeline per user message (each phase streams NDJSON events to the browser):
 *
 *   Step 1  Understand Task  – intent, reply style, long-term memory extraction
 *   Step 2  Decide           – plan which tools (if any) are required
 *   Step 3  Use Tool         – ReAct loop: Thought → Action → Observation …
 *   Step 4  Process          – NVIDIA LLM synthesis + deterministic safety checks
 *   Step 5  Respond          – Advice + AQI + Weather + 1 Eco Action
 *
 * Design rules:
 *   • Tool observations are the ONLY source of AQI / weather / tip / action data.
 *   • If a live-data tool fails we NEVER call the LLM to improvise numbers; the
 *     answer becomes the honest "Live data unavailable, try again." error.
 *   • Every LLM string passes through lib/safety.ts before reaching the user.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { randomUUID } from "node:crypto";

import {
  INTENT_LABELS,
  detectIntent,
  detectReplyStyle,
  extractCityCandidates,
  extractHealthIssue,
  extractName,
  parseSaveCommand,
  truncate,
  type Intent,
  type ReplyStyle,
} from "./agent-intents";
import { formatWeatherLine } from "./format";
import {
  NvidiaError,
  chatCompletion,
  type NvidiaChatResult,
  type NvidiaMessage,
} from "./nvidia";
import {
  LIVE_UNAVAILABLE_MESSAGE,
  buildHealthReminder,
  buildRuleBasedAdvice,
  cleanLlmText,
  containsPrescription,
  sanitizeAdvice,
  shouldRecommendAlert,
} from "./safety";
import {
  geocodeCity,
  get_air_quality,
  get_eco_tip,
  get_live_weather,
  save_user_action,
  ToolError,
} from "./tools";
import type {
  ActionStatus,
  AgentEvent,
  AgentStep,
  AirQualityResult,
  AqiSnapshot,
  ChatMessage,
  ChatRequestBody,
  EcoTip,
  FinalAnswer,
  HealthIssue,
  StatePatch,
  StepKey,
  UserAction,
  UserProfile,
  WeatherResult,
  WeatherSnapshot,
} from "./types";

// ─────────────────────────────────────────────────────────────────────────────
// Small utilities
// ─────────────────────────────────────────────────────────────────────────────

type ToolName = "get_live_weather" | "get_air_quality" | "get_eco_tip" | "save_user_action";

interface PlannedAction {
  tool: ToolName;
  args: Record<string, unknown>;
}

interface Observation {
  tool: ToolName;
  args: Record<string, unknown>;
  ok: boolean;
  data?: WeatherResult | AirQualityResult | EcoTip | UserAction;
  error?: { code: string; message: string };
}

const MAX_REACT_ITERATIONS = 4;

function str(v: unknown): string {
  return typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim() : "";
}

function normalizeProfile(p: Partial<UserProfile> | undefined): UserProfile {
  const health: HealthIssue =
    p?.health_issue === "Asthma" || p?.health_issue === "Allergy" || p?.health_issue === "None"
      ? p.health_issue
      : "Asthma";
  return {
    name: str(p?.name).slice(0, 40),
    city: str(p?.city).slice(0, 60) || "Tenkasi",
    health_issue: health,
    emergency_contact: str(p?.emergency_contact).slice(0, 80),
  };
}

function normalizeHistory(
  input: Array<{ role: string; content: string }> | undefined
): { role: "user" | "assistant"; content: string }[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter(
      (h): h is { role: "user" | "assistant"; content: string } =>
        !!h &&
        (h.role === "user" || h.role === "assistant") &&
        typeof h.content === "string" &&
        h.content.trim().length > 0
    )
    .slice(-6)
    .map((h) => ({ role: h.role, content: h.content.slice(0, 700) }));
}

function makeMessage(input: {
  content: string;
  structured?: FinalAnswer;
  meta?: ChatMessage["meta"];
}): ChatMessage {
  return {
    id: `msg_${randomUUID()}`,
    role: "assistant",
    content: input.content,
    createdAt: Date.now(),
    structured: input.structured,
    meta: input.meta ?? {},
  };
}

function toAqiSnapshot(a: AirQualityResult): AqiSnapshot {
  return {
    value: a.aqi,
    category: a.category,
    tone: a.tone,
    pm25: a.pm25,
    pm10: a.pm10,
    city: a.city,
    observedAt: a.observedAt,
  };
}

function toWeatherSnapshot(w: WeatherResult): WeatherSnapshot {
  return {
    tempC: w.temperatureC,
    feelsLikeC: w.apparentC,
    humidity: w.humidity,
    precipitationMm: w.precipitationMm,
    rainProbability: w.rainProbability,
    condition: w.condition,
    weatherCode: w.weatherCode,
    windSpeedKmh: w.windSpeedKmh,
    city: w.city,
    observedAt: w.observedAt,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Prompts
// ─────────────────────────────────────────────────────────────────────────────

const SAFETY_PROMPT = `SAFETY RULES (non-negotiable — also enforced by server-side filters):
1. NEVER prescribe or recommend medicines, inhalers, tablets, doses, steroids or any treatment. For personal medical guidance only say "Consult doctor".
2. NEVER claim or imply that you sent, triggered or will automatically send an emergency alert or contact anyone. The app always asks "Should I alert?" and waits for explicit user permission.
3. NEVER invent, estimate or alter AQI, PM2.5 or PM10 values. Use ONLY the live tool observations provided below. Never write numeric AQI or PM values inside "advice" — the app displays live values separately. Refer to air quality by category name. If live data is not provided, never state current AQI numbers.`;

const OUTPUT_JSON_LINE = `OUTPUT FORMAT & FRESHNESS: Answer ONLY the latest user message with a brand-new answer. Never copy, repeat or reuse any earlier EcoPilot reply or earlier eco action. Return ONLY one valid JSON object (no markdown fences, no commentary) with exactly these keys:
{"advice": "string", "eco_action": "string or null"}`;

function styleLine(style: ReplyStyle): string {
  if (style === "Tanglish") {
    return `LANGUAGE: The user wrote in Tanglish (Tamil in English letters). Reply in friendly, easy Tanglish mixed with simple English (example style: "AQI ippo sensitive groups-ku risk, so veliya poradha konjam neram thalli vai. Windows close pannu, and personal health advice-ku consult doctor."). Keep the JSON keys in English.`;
  }
  if (style === "Tamil") {
    return `LANGUAGE: The user wrote in Tamil. Reply in simple, natural Tamil (Tamil script) while keeping technical terms like AQI in English. Keep the JSON keys in English.`;
  }
  return `LANGUAGE: Reply in clear, simple English.`;
}

function profileBlock(profile: UserProfile): string {
  const hasIssue = profile.health_issue !== "None";
  return [
    `USER PROFILE (long-term memory — always respect it):`,
    `- Name: ${profile.name || "not shared"}`,
    `- City: ${profile.city}`,
    `- Health issue on file: ${profile.health_issue}${
      hasIssue
        ? ` (remembered from an earlier message — you MUST give health-aware advice and include the exact phrase "Consult doctor")`
        : ""
    }`,
    profile.emergency_contact
      ? `- Emergency contact on file: yes (you can NEVER contact them yourself)`
      : `- Emergency contact on file: no`,
  ].join("\n");
}

function buildLiveSystemPrompt(args: {
  profile: UserProfile;
  weather: WeatherResult;
  aqi: AirQualityResult;
  style: ReplyStyle;
  intent: Intent;
}): string {
  const { profile, weather, aqi, style, intent } = args;
  const hasIssue = profile.health_issue !== "None";
  return [
    `You are EcoPilot, an autonomous environmental action agent helping a user in ${profile.city}, India.`,
    ``,
    profileBlock(profile),
    ``,
    `LIVE TOOL OBSERVATIONS (authoritative, freshly fetched seconds ago):`,
    `- get_live_weather("${profile.city}"): ${weather.temperatureC}°C (feels like ${weather.apparentC}°C), humidity ${weather.humidity}%, rain now ${weather.precipitationMm} mm, rain chance today ${weather.rainProbability ?? "unknown"}%, wind ${weather.windSpeedKmh} km/h, ${weather.condition}, observed at ${weather.observedAt}.`,
    `- get_air_quality("${profile.city}"): US AQI ${aqi.aqi} — "${aqi.category}"; PM2.5 ${aqi.pm25} µg/m³; PM10 ${aqi.pm10} µg/m³; observed at ${aqi.observedAt}.`,
    ``,
    SAFETY_PROMPT,
    ``,
    `TASK: ${
      intent === "go_outside"
        ? "Decide whether it is safe for this user to go outside right now and give personalized, health-aware advice."
        : "Give a short, personalized live status summary and practical advice for this user."
    }`,
    `- advice: 2–4 short sentences, direct answer first, personalized to the health issue (if any) and to the weather. ${
      hasIssue
        ? `Because ${profile.health_issue} is on file, include the exact phrase "Consult doctor" for personal medical guidance.`
        : "If the user has no health condition, no medical disclaimer is needed."
    }`,
    `- eco_action: exactly ONE specific, practical eco action the user can do today, connected to the air/weather situation (max 22 words).`,
    `- Do NOT include numeric AQI or PM values in "advice"; the app renders them. Do not mention any medicine, inhaler or medical device.`,
    ``,
    styleLine(style),
    OUTPUT_JSON_LINE,
  ].join("\n");
}

function buildTipSystemPrompt(profile: UserProfile, tip: EcoTip, style: ReplyStyle): string {
  const hasIssue = profile.health_issue !== "None";
  return [
    `You are EcoPilot, an autonomous environmental action agent helping a user in ${profile.city}, India.`,
    ``,
    profileBlock(profile),
    ``,
    `LOCAL ECO TIP (from long-term eco_db.json — id ${tip.id}, category ${tip.category}):`,
    `- Title: ${tip.title}`,
    `- Tip: ${tip.tip}`,
    `- Impact: ${tip.impact}`,
    ``,
    SAFETY_PROMPT,
    ``,
    `TASK: Present THIS eco tip (title, tip and impact exactly as given above — never substitute a different tip) to the user in 2–3 short, friendly sentences, personalized for ${profile.city}. Keep the tip accurate — do not invent new statistics or numbers that are not in the tip above. ${
      hasIssue
        ? `Because ${profile.health_issue} is on file, add one short health reminder that air quality can affect ${profile.health_issue.toLowerCase()} and include the exact phrase "Consult doctor".`
        : ""
    }`,
    `- eco_action: the tip's title as a single actionable phrase.`,
    ``,
    styleLine(style),
    OUTPUT_JSON_LINE,
  ].join("\n");
}

function buildGeneralSystemPrompt(profile: UserProfile, style: ReplyStyle): string {
  const hasIssue = profile.health_issue !== "None";
  return [
    `You are EcoPilot, an autonomous environmental action agent helping a user in ${profile.city}, India.`,
    ``,
    profileBlock(profile),
    ``,
    `NO LIVE TOOLS WERE CALLED for this message, so you have NO live AQI, weather or pollution values. Never state current AQI numbers, temperatures, PM values or pollution levels. If the user asks about current air quality or weather, say you need a live check first and invite them to tap "Check My City Now" or ask "Should I go outside?".`,
    ``,
    SAFETY_PROMPT,
    ``,
    `TASK: Reply helpfully and briefly (1–3 sentences).
- For greetings or "what can you do": introduce yourself as EcoPilot, an autonomous environmental action agent that fetches live weather + AQI, remembers health conditions like ${profile.health_issue}, gives safety guardrails and saves eco actions. Suggest an example question.
- For environmental questions (e.g. water saving, pollution, recycling): answer briefly and accurately with practical, general knowledge.
- For medical questions: do not prescribe; say "Consult doctor".${hasIssue ? ` ${profile.health_issue} is on file — include the exact phrase "Consult doctor" for any health-related guidance.` : ""}`,
    `- eco_action: one practical eco action (max 20 words) relevant to the reply, or null for pure greetings.`,
    ``,
    styleLine(style),
    OUTPUT_JSON_LINE,
  ].join("\n");
}

function parseJsonObject(content: string): Record<string, unknown> | null {
  let text = String(content ?? "").trim();
  text = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  try {
    const direct = JSON.parse(text);
    if (direct && typeof direct === "object" && !Array.isArray(direct)) {
      return direct as Record<string, unknown>;
    }
  } catch {
    // fall through to brace extraction
  }
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      const sliced = JSON.parse(text.slice(start, end + 1));
      if (sliced && typeof sliced === "object" && !Array.isArray(sliced)) {
        return sliced as Record<string, unknown>;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

function parseAdviceJson(content: string): { advice: string; ecoAction: string | null } | null {
  const obj = parseJsonObject(content);
  if (!obj) return null;
  const advice = typeof obj.advice === "string" ? obj.advice : "";
  const ecoRaw =
    typeof obj.eco_action === "string"
      ? obj.eco_action
      : typeof obj.ecoAction === "string"
        ? obj.ecoAction
        : "";
  if (!advice && !ecoRaw) return null;
  let ecoAction = ecoRaw ? cleanLlmText(ecoRaw).replace(/^(?:eco\s*)?action\s*[:\-]\s*/i, "").slice(0, 160) : null;
  if (ecoAction && containsPrescription(ecoAction)) ecoAction = null;
  if (ecoAction && /^(?:null|none|n\/a|no)$/i.test(ecoAction)) ecoAction = null;
  return { advice, ecoAction: ecoAction || null };
}

/**
 * Fallback parser for models that answer in labelled plain text instead of the
 * requested JSON ("Advice: ... Eco Action: ..."). Keeps those answers usable.
 */
function extractLooseAdvice(content: string): { advice: string; ecoAction: string | null } {
  let t = cleanLlmText(content);
  let ecoAction: string | null = null;
  const ecoMatch = t.match(/\bEco\s*Action\s*[:\-–—]\s*(.+)$/i);
  if (ecoMatch && typeof ecoMatch.index === "number") {
    const value = ecoMatch[1].trim().replace(/\.$/, "");
    ecoAction = /^(?:none|null|n\/a|no)$/i.test(value) ? null : value.slice(0, 160);
    t = t.slice(0, ecoMatch.index).trim();
  }
  t = t.replace(/^Advice\s*[:\-–—]\s*/i, "").trim();
  if (ecoAction && containsPrescription(ecoAction)) ecoAction = null;
  return { advice: t, ecoAction };
}

function normalizeForCompare(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Eco actions already suggested in earlier assistant turns (from "Eco Action: ..." lines). */
function extractPriorEcoActions(priorAssistantTexts: string[]): Set<string> {
  const out = new Set<string>();
  for (const text of priorAssistantTexts) {
    const m = text.match(/\bEco\s*Action\s*:\s*(.+)/i);
    if (m?.[1]) {
      const action = m[1].split(/\s+—\s+/)[0];
      const norm = normalizeForCompare(action);
      if (norm) out.add(norm);
    }
  }
  return out;
}

/**
 * Deterministic guard against a known small-model failure mode: echoing an
 * earlier assistant answer (or its eco action) instead of answering the new
 * question. If the candidate is a near-copy of a previous reply it is rejected
 * and a fresh rule-based answer is built from the current tool observations.
 */
function isParrotedAdvice(candidate: string, priorAssistantTexts: string[]): boolean {
  const c = normalizeForCompare(candidate);
  if (c.length < 25) return false;
  const cWords = Array.from(new Set(c.split(" ").filter((w) => w.length >= 4)));
  for (const rawPrev of priorAssistantTexts) {
    const p = normalizeForCompare(rawPrev);
    if (!p) continue;
    if (p.includes(c) || c.includes(p)) return true;
    if (cWords.length >= 5) {
      const pWords = new Set(p.split(" ").filter((w) => w.length >= 4));
      let hits = 0;
      for (const w of cWords) if (pWords.has(w)) hits++;
      if (hits / cWords.length >= 0.82) return true;
    }
  }
  return false;
}

const TIP_MATCH_STOPWORDS = new Set([
  "with", "your", "only", "that", "this", "from", "when", "while", "into", "each", "every", "using",
  "wash", "saves", "save", "also", "more", "than", "them", "they", "have", "will", "just", "like",
  "some", "most", "much", "very", "good", "best", "make", "made", "used", "uses", "over", "less",
]);

/**
 * Grounding guard for eco tips: the generated advice must stay on the tip that
 * was actually read from eco_db.json and must not invent statistics. Any number
 * in the advice has to exist in the tip record itself.
 */
function adviceMatchesEcoTip(advice: string, tip: EcoTip): boolean {
  const lower = advice.toLowerCase();
  const source = `${tip.title} ${tip.tip}`.toLowerCase();
  const keywords = Array.from(new Set((source.match(/[a-z]{4,}/g) ?? []).filter((w) => !TIP_MATCH_STOPWORDS.has(w))));
  const hits = keywords.filter((w) => lower.includes(w.slice(0, Math.max(4, w.length - 2)))).length;
  const needs = Math.min(2, keywords.length);
  if (hits < needs) return false;

  const allowedNumbers = new Set(
    `${tip.title} ${tip.tip} ${tip.impact}`.match(/\d+(?:\.\d+)?/g) ?? []
  );
  const adviceNumbers = advice.match(/\d+(?:\.\d+)?/g) ?? [];
  return adviceNumbers.every((n) => allowedNumbers.has(n));
}

/**
 * Short-term memory for the LLM: earlier turns are attached to the system
 * prompt as context only (not as raw chat turns). Small models otherwise tend
 * to anchor on the previous assistant turn and copy it.
 */
function formatHistoryBlock(
  history: { role: "user" | "assistant"; content: string }[]
): string {
  if (history.length === 0) return "";
  const lines = history
    .slice(-4)
    .map(
      (h) =>
        `${h.role === "user" ? "User" : "EcoPilot"}: ${h.content.replace(/\s+/g, " ").trim().slice(0, 450)}`
    );
  return [
    ``,
    ``,
    `EARLIER CONVERSATION (short-term memory — context only, do not continue it):`,
    ...lines.map((l) => `- ${l}`),
    `Rules for the earlier conversation: answer ONLY the latest user message. NEVER copy, repeat or reuse an earlier EcoPilot reply, eco action, or stale AQI/weather/PM number.`,
  ].join("\n");
}

// ─────────────────────────────────────────────────────────────────────────────
// ReAct loop helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * THOUGHT → ACTION decision function.
 * Looks at the scratchpad (observations collected so far) and decides the next
 * tool action. Returns null when the agent has enough observations to answer
 * (or when a tool failed — the agent never retries with guesses).
 */
function chooseNextAction(
  scratchpad: Observation[],
  intent: Intent,
  profile: UserProfile,
  saveCmd: { action: string | null; status: ActionStatus } | null,
  tipCategory: string
): PlannedAction | null {
  // If anything failed we stop immediately: no clever retries, no guessing.
  if (scratchpad.some((o) => !o.ok)) return null;

  const has = (tool: ToolName) => scratchpad.some((o) => o.tool === tool);

  if (intent === "go_outside" || intent === "check_city") {
    if (!has("get_live_weather")) {
      return { tool: "get_live_weather", args: { city: profile.city } };
    }
    if (!has("get_air_quality")) {
      return { tool: "get_air_quality", args: { city: profile.city } };
    }
    return null;
  }

  if (intent === "water_tip") {
    if (!has("get_eco_tip")) {
      return { tool: "get_eco_tip", args: { category: tipCategory } };
    }
    return null;
  }

  if (intent === "save_action" && saveCmd?.action) {
    if (!has("save_user_action")) {
      return { tool: "save_user_action", args: { action: saveCmd.action, status: saveCmd.status } };
    }
    return null;
  }

  return null;
}

function reactThought(action: PlannedAction, scratchpad: Observation[]): string {
  const done = scratchpad.filter((o) => o.ok).map((o) => o.tool);
  switch (action.tool) {
    case "get_live_weather":
      return `I need fresh weather for "${action.args.city}" before I can judge if it is safe to go outside. Calling get_live_weather().`;
    case "get_air_quality":
      return done.includes("get_live_weather")
        ? `Weather observation is in. Now I need the live AQI and PM values to check pollution risk. Calling get_air_quality().`
        : `I need the live AQI, PM2.5 and PM10 readings. Calling get_air_quality().`;
    case "get_eco_tip":
      return `A real tip from my local eco knowledge base beats a made-up one. Calling get_eco_tip().`;
    case "save_user_action":
      return `I should persist this eco action with its status so it becomes part of long-term memory. Calling save_user_action().`;
  }
}

function toolCallLabel(action: PlannedAction): string {
  const entries = Object.entries(action.args);
  if (entries.length === 0) return `${action.tool}()`;
  const inner = entries
    .map(([k, v]) => `${k}: ${typeof v === "string" ? `"${truncate(v, 60)}"` : JSON.stringify(v)}`)
    .join(", ");
  return `${action.tool}({ ${inner} })`;
}

async function executeAction(action: PlannedAction, city: string): Promise<Observation> {
  try {
    switch (action.tool) {
      case "get_live_weather": {
        const data = await get_live_weather(String(action.args.city ?? city));
        return { tool: action.tool, args: action.args, ok: true, data };
      }
      case "get_air_quality": {
        const data = await get_air_quality(String(action.args.city ?? city));
        return { tool: action.tool, args: action.args, ok: true, data };
      }
      case "get_eco_tip": {
        const data = get_eco_tip(String(action.args.category ?? "any"));
        return { tool: action.tool, args: action.args, ok: true, data };
      }
      case "save_user_action": {
        const data = await save_user_action({
          action: String(action.args.action ?? ""),
          status: String(action.args.status ?? "Pending"),
          city,
        });
        return { tool: action.tool, args: action.args, ok: true, data };
      }
    }
  } catch (err) {
    const e = err as ToolError;
    return {
      tool: action.tool,
      args: action.args,
      ok: false,
      error: {
        code: e?.code || "TOOL_ERROR",
        message: e?.message || "The tool call failed.",
      },
    };
  }
}

function observationSummary(obs: Observation): string {
  if (!obs.ok || !obs.data) return "No data returned.";
  switch (obs.tool) {
    case "get_live_weather": {
      const w = obs.data as WeatherResult;
      return `${w.city}: ${w.temperatureC}°C, ${w.humidity}% humidity, ${w.precipitationMm} mm rain, ${w.condition} · source: ${w.source}`;
    }
    case "get_air_quality": {
      const a = obs.data as AirQualityResult;
      return `US AQI ${a.aqi} — ${a.category}; PM2.5 ${a.pm25} µg/m³; PM10 ${a.pm10} µg/m³ · source: ${a.source}`;
    }
    case "get_eco_tip": {
      const t = obs.data as EcoTip;
      return `[${t.id}] "${t.title}" (${t.category}) · source: ${t.source}`;
    }
    case "save_user_action": {
      const u = obs.data as UserAction;
      return `Saved ${u.id} · "${truncate(u.action, 64)}" · status ${u.status}${u.persisted ? " · written to server action store" : " · server store read-only (kept in localStorage)"}`;
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Content builders (plain-text version stored in chat history)
// ─────────────────────────────────────────────────────────────────────────────

function buildLiveContent(a: FinalAnswer): string {
  const parts: string[] = [`Advice: ${a.advice}`];
  if (a.aqi) {
    parts.push(`AQI: ${a.aqi.value} (${a.aqi.category}) · PM2.5 ${a.aqi.pm25} µg/m³ · PM10 ${a.aqi.pm10} µg/m³`);
  }
  if (a.weather) parts.push(`Weather: ${formatWeatherLine(a.weather)}`);
  if (a.ecoAction) parts.push(`Eco Action: ${a.ecoAction}`);
  return parts.join("\n");
}

function buildSimpleContent(advice: string, ecoAction: string | null, suffix?: string): string {
  const parts = [`Advice: ${advice}`];
  if (ecoAction) parts.push(`Eco Action: ${ecoAction}${suffix ? ` — ${suffix}` : ""}`);
  return parts.join("\n");
}

// ─────────────────────────────────────────────────────────────────────────────
// Main agent entry point
// ─────────────────────────────────────────────────────────────────────────────

export async function runAgent(
  body: ChatRequestBody,
  emit: (event: AgentEvent) => void
): Promise<void> {
  const message = str(body?.message).slice(0, 1000);
  let profile = normalizeProfile(body?.profile);
  const context = body?.context ?? {};
  const lastSuggested = str(context.lastSuggestedAction) || null;

  if (!message) {
    emit({
      type: "message",
      message: makeMessage({
        content: "Please type a question first — for example: “Should I go outside?”",
        meta: { error: true },
      }),
    });
    return;
  }

  // ── Step event plumbing ────────────────────────────────────────────────────
  const stepState = new Map<number, AgentStep>();
  const stepStarts = new Map<number, number>();

  const beginStep = (id: number, key: StepKey, title: string, detail: string, tool?: string) => {
    stepStarts.set(id, Date.now());
    const step: AgentStep = {
      id,
      key,
      title,
      detail,
      status: "active",
      lines: [],
      tool,
      startedAt: Date.now(),
    };
    stepState.set(id, step);
    emit({ type: "step", step });
  };

  const patchStep = (id: number, patch: Partial<AgentStep>) => {
    const cur = stepState.get(id);
    if (!cur) return;
    const next: AgentStep = { ...cur, ...patch };
    stepState.set(id, next);
    emit({ type: "step", step: next });
  };

  const pushLine = (id: number, line: string) => {
    const cur = stepState.get(id);
    if (!cur) return;
    patchStep(id, { lines: [...(cur.lines ?? []), line] });
  };

  const endStep = (id: number, patch: Partial<AgentStep> = {}) => {
    const cur = stepState.get(id);
    if (!cur) return;
    const started = stepStarts.get(id) ?? Date.now();
    patchStep(id, {
      ...patch,
      status: patch.status ?? "done",
      durationMs: Math.max(1, Date.now() - started),
    });
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // STEP 1 — UNDERSTAND TASK (+ long-term memory extraction)
  // ═══════════════════════════════════════════════════════════════════════════
  beginStep(1, "understand", "Understand Task", "Parsing intent, language and long-term memory…");

  const style = detectReplyStyle(message);
  const intent = detectIntent(message);
  const memoryPatch: StatePatch = {};
  const memoryNotes: string[] = [];

  // Health condition memory: once mentioned, it stays in state.health_issue
  // (persisted to localStorage) and is re-injected into every prompt.
  const health = extractHealthIssue(message, profile.health_issue);
  if (health.changed) {
    profile = { ...profile, health_issue: health.value };
    memoryPatch.health_issue = health.value;
    memoryNotes.push(`Memory saved: health_issue = "${health.value}" (remembered for all future answers)`);
  }

  const name = extractName(message);
  if (name && name.toLowerCase() !== profile.name.toLowerCase()) {
    profile = { ...profile, name };
    memoryPatch.name = name;
    memoryNotes.push(`Memory saved: name = "${name}"`);
  }

  // Location memory: only accept a city after the geocoder confirms it exists.
  const cityCandidates = extractCityCandidates(message);
  for (const candidate of cityCandidates) {
    if (candidate.toLowerCase() === profile.city.toLowerCase()) continue;
    try {
      await geocodeCity(candidate);
      profile = { ...profile, city: candidate };
      memoryPatch.location = candidate;
      memoryNotes.push(`Memory saved: location = "${candidate}" (verified with the Open-Meteo geocoder)`);
      break;
    } catch {
      // Not a real place (or geocoder unreachable) — keep the previous city.
    }
  }

  const healthMemoryLine =
    profile.health_issue !== "None"
      ? `Memory applied: health_issue = "${profile.health_issue}" (long-term memory) → health warnings required`
      : `Memory: no health condition on file`;

  endStep(1, {
    detail: `Intent: ${INTENT_LABELS[intent]} · Style: ${style} · Health: ${profile.health_issue}`,
    lines: [`Question: "${truncate(message, 150)}"`, healthMemoryLine, ...memoryNotes],
  });

  if (Object.keys(memoryPatch).length > 0) {
    emit({ type: "state", patch: memoryPatch });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // STEP 2 — DECIDE (which tools does this thought require?)
  // ═══════════════════════════════════════════════════════════════════════════
  const needsLive = intent === "go_outside" || intent === "check_city";
  const tipCategory = /water|jal|save water/i.test(message) ? "water" : "any";
  const saveCmd =
    intent === "save_action" ? parseSaveCommand(message, lastSuggested) : null;

  let decideDetail: string;
  let decideThought: string;
  let plannedTools: ToolName[] = [];

  if (needsLive) {
    plannedTools = ["get_live_weather", "get_air_quality"];
    decideDetail = "Need Weather + AQI tools";
    decideThought = `Thought: The user asks ${
      intent === "go_outside" ? "whether it is safe to go outside" : "for the live conditions"
    } in ${profile.city}. I cannot answer that from memory — I need fresh weather and AQI observations first.`;
  } else if (intent === "water_tip") {
    plannedTools = ["get_eco_tip"];
    decideDetail = "Need Eco Tip tool (local eco_db.json)";
    decideThought = `Thought: The user wants a ${tipCategory === "water" ? "water-saving " : ""}eco tip. I should pull one from my local eco knowledge base instead of making something up.`;
  } else if (intent === "save_action") {
    if (saveCmd?.action) {
      plannedTools = ["save_user_action"];
      decideDetail = "Need save_user_action tool";
      decideThought = `Thought: The user wants to save or complete an eco action with status "${saveCmd.status}". I should persist it with save_user_action().`;
    } else {
      decideDetail = "No action text yet — ask the user";
      decideThought =
        "Thought: The user wants to save an action, but I don't know which one yet. I'll ask for the text instead of guessing.";
    }
  } else if (intent === "alert") {
    decideDetail = "No tool — safety gate first";
    decideThought =
      "Thought: The user mentions an emergency alert. I have no permission to alert anyone and no alert tool exists — I must ask for explicit permission first.";
  } else {
    decideDetail = "No live tools needed — direct reply";
    decideThought =
      "Thought: This message doesn't need live weather or AQI data. I can answer directly with the LLM.";
  }

  beginStep(2, "decide", "Decide", decideDetail);
  pushLine(2, decideThought);
  pushLine(
    2,
    profile.health_issue !== "None"
      ? `Health memory check: ${profile.health_issue} on file → health-aware language + "Consult doctor" required.`
      : `Health memory check: no health condition on file.`
  );
  pushLine(
    2,
    plannedTools.length > 0
      ? `Planned actions: ${plannedTools.map((t, i) => `${t}(${i === 0 ? profile.city : "…"})`).join(" → ")}`
      : "Planned actions: none"
  );
  endStep(2);

  // ═══════════════════════════════════════════════════════════════════════════
  // STEP 3 — USE TOOL (ReAct loop: Thought → Action → Observation)
  // ═══════════════════════════════════════════════════════════════════════════
  const actDetail =
    plannedTools.length === 0
      ? "None — no external tool needed"
      : needsLive
        ? "get_live_weather() + get_air_quality()"
        : plannedTools.map((t) => `${t}()`).join(" + ");
  beginStep(3, "act", "Use Tool", actDetail);

  const scratchpad: Observation[] = [];

  if (plannedTools.length === 0) {
    pushLine(3, "Action: none (no tool required for this thought)");
    endStep(3);
  } else {
    // ── ReAct LOOP ───────────────────────────────────────────────────────────
    // Each iteration is one reasoning cycle:
    //   1. THOUGHT     – inspect the scratchpad and choose the next action.
    //   2. ACTION      – call the chosen tool (a real server function).
    //   3. OBSERVATION – append the tool's result (or error) to the scratchpad.
    // The loop stops when the agent chooses to finish, an error occurs, or the
    // MAX_REACT_ITERATIONS safety bound is reached.
    for (let i = 0; i < MAX_REACT_ITERATIONS; i++) {
      const next = chooseNextAction(scratchpad, intent, profile, saveCmd, tipCategory);
      if (!next) {
        pushLine(
          3,
          scratchpad.some((o) => !o.ok)
            ? "Thought: A tool failed — stop here. I will not retry with guessed values."
            : "Thought: I now have all the observations I need to answer safely."
        );
        break;
      }
      pushLine(3, `Thought: ${reactThought(next, scratchpad)}`);
      pushLine(3, `Action: ${toolCallLabel(next)}`);
      const observation = await executeAction(next, profile.city);
      scratchpad.push(observation);
      pushLine(
        3,
        observation.ok
          ? `Observation: ${observationSummary(observation)}`
          : `Observation: ERROR ${observation.error?.code} — ${observation.error?.message}`
      );
      if (!observation.ok) break;
    }
    // ── end ReAct loop ───────────────────────────────────────────────────────

    const failed = scratchpad.find((o) => !o.ok);
    endStep(3, failed ? { status: "error" } : {});
  }

  // Collect observations
  const weatherObs = scratchpad.find((o) => o.tool === "get_live_weather" && o.ok);
  const aqiObs = scratchpad.find((o) => o.tool === "get_air_quality" && o.ok);
  const tipObs = scratchpad.find((o) => o.tool === "get_eco_tip" && o.ok);
  const savedObs = scratchpad.find((o) => o.tool === "save_user_action" && o.ok);
  const failedObs = scratchpad.find((o) => !o.ok);

  const weather = weatherObs ? (weatherObs.data as WeatherResult) : null;
  const aqi = aqiObs ? (aqiObs.data as AirQualityResult) : null;
  const tip = tipObs ? (tipObs.data as EcoTip) : null;
  const saved = savedObs ? (savedObs.data as UserAction) : null;

  // Successful live observations are pushed to the dashboard cards immediately,
  // even if a later step fails.
  if (weather || aqi) {
    const early: StatePatch = {};
    if (weather) {
      early.weather = weather;
      early.weatherError = null;
    }
    if (aqi) {
      early.aqi = aqi;
      early.aqiError = null;
    }
    emit({ type: "state", patch: early });
  }

  const healthReminder = buildHealthReminder(profile.health_issue);
  const toolNames = scratchpad.map((o) => o.tool);

  // ═══════════════════════════════════════════════════════════════════════════
  // BRANCH A — a tool failed. NEVER hallucinate: skip the LLM, return error.
  // ═══════════════════════════════════════════════════════════════════════════
  if (failedObs) {
    const failedTool = failedObs.tool;
    beginStep(4, "process", "Process", "Live data missing — refusing to guess AQI");

    const isLiveFailure = failedTool === "get_live_weather" || failedTool === "get_air_quality";
    let errorTitle: string;
    let advice: string;
    if (failedTool === "get_air_quality") {
      errorTitle = LIVE_UNAVAILABLE_MESSAGE;
      advice = `I couldn't reach the live air quality service for ${profile.city}, so I won't guess your AQI. ${LIVE_UNAVAILABLE_MESSAGE}`;
    } else if (failedTool === "get_live_weather") {
      errorTitle = LIVE_UNAVAILABLE_MESSAGE;
      advice = `I couldn't reach the live weather service for ${profile.city}, so I won't guess the conditions. ${LIVE_UNAVAILABLE_MESSAGE}`;
    } else if (failedTool === "get_eco_tip") {
      errorTitle = "Eco tip unavailable";
      advice = "I couldn't read my local eco knowledge base right now. Please try again.";
    } else {
      errorTitle = "Couldn't save action";
      advice = "I couldn't save that eco action right now. Please try again.";
    }

    pushLine(
      4,
      `Thought: ${failedTool} failed with ${failedObs.error?.code}. I must not invent or estimate values.`
    );
    pushLine(
      4,
      isLiveFailure
        ? "Decision: Skip the NVIDIA LLM for this answer so no hallucinated AQI or weather numbers can be generated."
        : "Decision: Report the error honestly instead of pretending it worked."
    );
    endStep(4, { status: "error" });

    const errorPatch: StatePatch = {};
    if (failedTool === "get_air_quality") errorPatch.aqiError = LIVE_UNAVAILABLE_MESSAGE;
    if (failedTool === "get_live_weather") errorPatch.weatherError = LIVE_UNAVAILABLE_MESSAGE;

    beginStep(
      5,
      "respond",
      "Respond",
      isLiveFailure ? "Honest error — “Live data unavailable, try again.”" : "Honest error response"
    );
    pushLine(5, `Responding: ${errorTitle}`);
    endStep(5);

    const structured: FinalAnswer = {
      kind: "error",
      advice,
      aqi: aqi ? toAqiSnapshot(aqi) : null,
      weather: weather ? toWeatherSnapshot(weather) : null,
      ecoAction: null,
      errorTitle,
      healthReminder: isLiveFailure ? healthReminder : null,
    };
    const chatMessage = makeMessage({
      content: isLiveFailure ? `${LIVE_UNAVAILABLE_MESSAGE}\n\n${advice}` : advice,
      structured,
      meta: { error: true, tools: toolNames },
    });

    if (Object.keys(errorPatch).length > 0) emit({ type: "state", patch: errorPatch });
    emit({ type: "message", message: chatMessage });
    return;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // BRANCH B — save_user_action (deterministic, no LLM needed)
  // ═══════════════════════════════════════════════════════════════════════════
  if (intent === "save_action") {
    beginStep(4, "process", "Process", "Update long-term memory — deterministic write (no LLM needed)");

    if (!saveCmd?.action || !saved) {
      pushLine(4, "Thought: There is no action text to persist yet, so I won't call save_user_action().");
      endStep(4);
      beginStep(5, "respond", "Respond", "Ask the user which eco action to save");
      pushLine(5, "Responding: ask for the action text.");
      endStep(5);

      const structured: FinalAnswer = {
        kind: "general",
        advice:
          "Which eco action should I save? Tell me like this: “Save this action: Plant a tree” — or ask me for a tip first and I'll offer one you can save.",
        aqi: null,
        weather: null,
        ecoAction: null,
        healthReminder,
      };
      emit({
        type: "message",
        message: makeMessage({ content: buildSimpleContent(structured.advice, null), structured }),
      });
      return;
    }

    pushLine(4, `Observation: saved record ${saved.id} · status = ${saved.status}`);
    pushLine(
      4,
      saved.persisted
        ? "Long-term memory: written to the server action store AND mirrored to browser localStorage via Zustand."
        : "Long-term memory: server store was read-only, so the record is kept in browser localStorage via Zustand."
    );
    endStep(4);

    const isDone = saved.status === "Done";
    beginStep(
      5,
      "respond",
      "Respond",
      isDone ? "Confirm completed action + Eco Score update" : "Confirm action saved as Pending"
    );
    pushLine(5, `Answer parts: Advice + 1 Eco Action (status: ${saved.status}) + health reminder`);
    endStep(5);

    const advice = isDone
      ? `Marked as done: “${saved.action}”. Nice work — this action now counts toward your Eco Score.`
      : `Saved to your Eco Actions as Pending: “${saved.action}”. You can mark it done anytime from the Action Tracker.`;
    const structured: FinalAnswer = {
      kind: "saved",
      advice,
      aqi: null,
      weather: null,
      ecoAction: saved.action,
      ecoActionImpact: `Status: ${saved.status}`,
      healthReminder,
    };
    const chatMessage = makeMessage({
      content: buildSimpleContent(advice, saved.action, `status: ${saved.status}`),
      structured,
      meta: { tools: toolNames },
    });
    emit({
      type: "state",
      patch: { userAction: saved, suggestedAction: saved.action, alertRecommendation: null },
    });
    emit({ type: "message", message: chatMessage });
    return;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // BRANCH C — alert intent. Policy-gated: never sends, always asks first.
  // ═══════════════════════════════════════════════════════════════════════════
  if (intent === "alert") {
    beginStep(4, "process", "Process", "Safety guardrail — emergency alert requires explicit user permission");
    pushLine(4, "Thought: I must never alert anyone on my own. The user has to confirm explicitly first.");
    pushLine(4, "Guardrail: No alert has been sent, queued or scheduled. A consent card is shown instead.");
    endStep(4);

    const alertQuestion = "Should I alert your emergency contact?";
    const alertReason = "EcoPilot never sends an emergency alert without your explicit confirmation.";

    beginStep(5, "respond", "Respond", "Ask “Should I alert your emergency contact?” and wait for permission");
    pushLine(5, "Answer parts: Advice + alert consent question (no alert sent)");
    endStep(5);

    const advice =
      "I have not sent any alert — I never do that without your permission. Should I alert your emergency contact? If you tap “Yes, alert”, I'll ask you to confirm once more, and only then record it in your local alert log.";
    const structured: FinalAnswer = {
      kind: "alert",
      advice,
      aqi: null,
      weather: null,
      ecoAction: null,
      alertRecommended: true,
      alertQuestion,
      alertReason,
      healthReminder,
    };
    emit({
      type: "state",
      patch: {
        alertRecommendation: { recommended: true, question: alertQuestion, reason: alertReason },
      },
    });
    emit({
      type: "message",
      message: makeMessage({
        content: `Advice: ${advice}\nSafety: Should I alert your emergency contact? (waiting for your permission)`,
        structured,
        meta: { tools: toolNames },
      }),
    });
    return;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // STEP 4 — PROCESS with NVIDIA LLM (live check / eco tip / general)
  // ═══════════════════════════════════════════════════════════════════════════
  const step4Detail = needsLive
    ? `Combine results with NVIDIA LLM, check health_issue: ${profile.health_issue}`
    : intent === "water_tip"
      ? `Combine eco tip with NVIDIA LLM, check health_issue: ${profile.health_issue}`
      : `Compose answer with NVIDIA LLM, check health_issue: ${profile.health_issue}`;
  beginStep(4, "process", "Process", step4Detail);

  pushLine(
    4,
    needsLive
      ? `Thought: I have live weather and AQI observations. health_issue = ${profile.health_issue} → apply health-aware language.`
      : intent === "water_tip"
        ? `Thought: I have eco tip ${tip?.id ?? "?"} from the local knowledge base. health_issue = ${profile.health_issue} → personalize carefully.`
        : `Thought: No live tools needed. health_issue = ${profile.health_issue} → apply output safety rules.`
  );

  // Assemble the prompt: system rules + short-term memory (history) + question
  let systemPrompt: string;
  if (needsLive && weather && aqi) {
    systemPrompt = buildLiveSystemPrompt({ profile, weather, aqi, style, intent });
  } else if (intent === "water_tip" && tip) {
    systemPrompt = buildTipSystemPrompt(profile, tip, style);
  } else {
    systemPrompt = buildGeneralSystemPrompt(profile, style);
  }
  const history = normalizeHistory(context.history);
  const priorAssistantTexts = history
    .filter((h) => h.role === "assistant")
    .map((h) => h.content);
  // Short-term memory is folded into the system prompt (context only) instead
  // of raw assistant turns — the active NVIDIA fallback model otherwise tends
  // to echo the previous assistant answer on follow-up questions.
  const messages: NvidiaMessage[] = [
    { role: "system", content: `${systemPrompt}${formatHistoryBlock(history)}` },
    { role: "user", content: message },
  ];

  let llm: NvidiaChatResult | null = null;
  let llmError: NvidiaError | null = null;
  try {
    llm = await chatCompletion({ messages, maxTokens: 600, temperature: 0.35, timeoutMs: 30000 });
  } catch (err) {
    llmError =
      err instanceof NvidiaError ? err : new NvidiaError("NVIDIA_ERROR", "NVIDIA request failed.");
  }

  if (llm) {
    emit({
      type: "usage",
      usage: {
        prompt: llm.usage.prompt,
        completion: llm.usage.completion,
        total: llm.usage.total,
        model: llm.model,
      },
    });
    pushLine(
      4,
      `NVIDIA: ${llm.model} answered${
        llm.fallback ? ` (requested ${llm.requestedModel} is retired → automatic fallback)` : ""
      } · ${llm.usage.total} tokens (${llm.usage.prompt} in / ${llm.usage.completion} out)`
    );
  } else {
    pushLine(
      4,
      `NVIDIA error: ${llmError?.code ?? "UNKNOWN"} — ${llmError?.message ?? "request failed"}`
    );
  }

  const parsedRaw = llm ? parseAdviceJson(llm.content) : null;
  // Reject a reply that just echoes an earlier assistant answer.
  const parroted = !!parsedRaw && isParrotedAdvice(parsedRaw.advice, priorAssistantTexts);
  const parsed = parroted ? null : parsedRaw;
  // Some replies come back as labelled plain text rather than JSON — keep them.
  const loose = llm && !parsedRaw ? extractLooseAdvice(llm.content) : null;
  const llmAdvice = parsed?.advice || loose?.advice || (llm && !parsedRaw && !loose ? cleanLlmText(llm.content) : "");
  if (parroted) {
    pushLine(
      4,
      "Safety filter: the model repeated an earlier reply → discarded it and rebuilt a fresh answer from tool observations."
    );
  }

  // ── General conversation ───────────────────────────────────────────────────
  if (intent === "general") {
    if (!llm) {
      pushLine(4, "Decision: No live data is involved, so return a transparent service error instead of guessing.");
      endStep(4, { status: "error" });
      beginStep(5, "respond", "Respond", "Report AI service unavailable");
      endStep(5);
      const advice =
        "EcoPilot's AI service is temporarily unavailable, so I can't answer that right now. Live weather and AQI checks still work, or please try again in a moment.";
      emit({
        type: "message",
        message: makeMessage({
          content: advice,
          structured: {
            kind: "error",
            advice,
            aqi: null,
            weather: null,
            ecoAction: null,
            errorTitle: "AI service unavailable, try again.",
            healthReminder,
          },
          meta: { error: true, model: null, tokens: 0 },
        }),
      });
      return;
    }

    const rawAdvice = llmAdvice || cleanLlmText(llm.content);
    const fallbackAdvice = () =>
      `I'm EcoPilot, your environmental action agent for ${profile.city}. Ask me “Should I go outside?” or tap “Check My City Now” and I'll fetch live weather and AQI before answering.`;
    const san = sanitizeAdvice(rawAdvice, {
      healthIssue: profile.health_issue,
      live: null,
      fallback: fallbackAdvice,
    });
    const ruleBased = san.usedFallback;

    pushLine(
      4,
      `Guardrail check: prescription ${san.blockedPrescription ? "blocked → safe fallback advice" : "clean"} · alert claims ${
        san.removedAlertClaim ? "stripped" : "none"
      } · no numeric AQI/PM claims allowed`
    );
    if (ruleBased && !parroted) {
      pushLine(
        4,
        san.blockedPrescription
          ? "Safety filter: unsafe medical wording blocked → safe fallback reply substituted."
          : "LLM reply was unusable → safe fallback reply substituted."
      );
    }
    endStep(4);

    beginStep(5, "respond", "Respond", "Personalized answer (no live data attached)");
    const ecoAction = parsed?.ecoAction ?? loose?.ecoAction ?? null;
    pushLine(
      5,
      `Answer parts: Advice${ecoAction ? " + 1 Eco Action" : ""}${healthReminder ? " + health reminder" : ""}`
    );
    endStep(5);

    const structured: FinalAnswer = {
      kind: "general",
      advice: san.advice,
      aqi: null,
      weather: null,
      ecoAction,
      healthReminder,
      alertRecommended: false,
      fallback: ruleBased,
    };
    const patch: StatePatch = { alertRecommendation: null };
    if (ecoAction) patch.suggestedAction = ecoAction;
    emit({ type: "state", patch });
    emit({
      type: "message",
      message: makeMessage({
        content: buildSimpleContent(san.advice, ecoAction),
        structured,
        meta: {
          model: llm.model,
          tokens: llm.usage.total,
          fallback: ruleBased,
          modelFallback: llm.fallback,
          tools: toolNames,
        },
      }),
    });
    return;
  }

  // ── Water / eco tip ────────────────────────────────────────────────────────
  if (intent === "water_tip" && tip) {
    const fallbackAdvice = () =>
      cleanLlmText(
        `${tip.emoji} ${tip.title}: ${tip.tip} ${tip.impact}${
          profile.health_issue !== "None"
            ? ` ${profile.health_issue} note: air quality can trigger symptoms, so check live AQI before heading out.`
            : ""
        }`
      );
    // Grounding guard: the LLM text must present THIS tip from eco_db.json and
    // must not invent numbers. Otherwise the exact knowledge-base text is used.
    const tipCandidate = parsed?.advice ?? "";
    const tipGrounded = !!tipCandidate && adviceMatchesEcoTip(tipCandidate, tip);
    const san = sanitizeAdvice(tipGrounded ? tipCandidate : "", {
      healthIssue: profile.health_issue,
      live: null,
      fallback: fallbackAdvice,
    });
    const ruleBased = san.usedFallback;

    pushLine(
      4,
      `Guardrail check: prescription ${san.blockedPrescription ? "blocked → safe tip text used" : "clean"} · alert claims ${
        san.removedAlertClaim ? "stripped" : "none"
      } · tip grounding ${tipGrounded ? "matches eco_db.json" : "not accepted"}`
    );
    if (ruleBased && !parroted) {
      pushLine(
        4,
        llm
          ? san.blockedPrescription
            ? "Safety filter: unsafe medical wording blocked → rule-based tip text substituted."
            : tipCandidate && !tipGrounded
              ? "Safety filter: LLM answer drifted from eco_db.json or invented numbers → exact knowledge-base tip substituted."
              : "LLM reply was unusable → rule-based tip text substituted."
          : "NVIDIA unavailable → rule-based tip text generated from eco_db.json."
      );
    }
    endStep(4);

    beginStep(5, "respond", "Respond", "Personalized water-saving tip + 1 Eco Action");
    const ecoAction = tip.title;
    const ecoActionImpact = `${tip.tip} ${tip.impact}`;
    pushLine(
      5,
      `Answer parts: Advice + 1 Eco Action (${tip.id})${healthReminder ? " + health reminder" : ""}`
    );
    endStep(5);

    const structured: FinalAnswer = {
      kind: "eco_tip",
      advice: san.advice,
      aqi: null,
      weather: null,
      ecoAction,
      ecoActionImpact,
      ecoTipId: tip.id,
      healthReminder,
      alertRecommended: false,
      fallback: ruleBased,
    };
    emit({
      type: "state",
      patch: { suggestedAction: ecoAction, tipCategory: tip.category, alertRecommendation: null },
    });
    emit({
      type: "message",
      message: makeMessage({
        content: buildSimpleContent(san.advice, ecoAction, tip.impact),
        structured,
        meta: {
          model: llm?.model ?? null,
          tokens: llm?.usage.total ?? 0,
          fallback: ruleBased,
          modelFallback: llm?.fallback ?? false,
          tools: toolNames,
        },
      }),
    });
    return;
  }

  // ── Live weather + AQI (go_outside / check_city) ───────────────────────────
  if (needsLive && weather && aqi) {
    const aqiSnap = toAqiSnapshot(aqi);
    const weatherSnap = toWeatherSnapshot(weather);
    const liveNumbers = { aqi: aqi.aqi, pm25: aqi.pm25, pm10: aqi.pm10 };
    const fallbackAdvice = () =>
      buildRuleBasedAdvice({
        city: weather.city,
        aqi: aqiSnap,
        weather: weatherSnap,
        healthIssue: profile.health_issue,
        note: !llm
          ? "The AI summary is temporarily unavailable, so this is a rule-based summary built only from live tool data."
          : undefined,
      });
    const san = sanitizeAdvice(parsed?.advice || (loose?.advice ?? ""), {
      healthIssue: profile.health_issue,
      live: liveNumbers,
      fallback: fallbackAdvice,
    });
    const ruleBased = san.usedFallback;

    pushLine(
      4,
      `Guardrail check: prescription ${san.blockedPrescription ? "blocked → safe fallback advice" : "clean"} · alert claims ${
        san.removedAlertClaim ? "stripped" : "none"
      } · AQI numbers ${san.reconciledNumbers ? "reconciled with live tools" : "verified against live tools"}`
    );
    if (ruleBased && !parroted) {
      pushLine(
        4,
        llm
          ? san.blockedPrescription
            ? "Safety filter: unsafe medical wording blocked → rule-based data summary substituted."
            : "LLM reply was unusable → rule-based data summary substituted."
          : "NVIDIA unavailable → rule-based advice generated from live weather + AQI data."
      );
    }
    endStep(4);

    // 1 Eco Action: prefer the LLM's suggestion (checked), else fall back to a
    // real tip from the local eco_db.json so we never show an empty action.
    // An action already suggested in an earlier turn is never repeated.
    const priorEcoActions = extractPriorEcoActions(priorAssistantTexts);
    let ecoAction = parsed?.ecoAction ?? null;
    if (ecoAction && priorEcoActions.has(normalizeForCompare(ecoAction))) {
      ecoAction = null;
    }
    let ecoActionImpact: string | null = null;
    let ecoTipId: string | null = null;
    if (!ecoAction) {
      const t = get_eco_tip("air");
      ecoAction = t.title;
      ecoActionImpact = `${t.tip} ${t.impact}`;
      ecoTipId = t.id;
    }

    // Alert recommendation is computed by deterministic policy, never by the LLM.
    const alert = shouldRecommendAlert(aqi.aqi, profile.health_issue);
    const alertRec = alert.recommended
      ? { recommended: true, question: alert.question, reason: alert.reason }
      : null;

    const respondDetail =
      intent === "go_outside"
        ? "Respond: Personalized advice + AQI + Weather + 1 Eco Action"
        : "Respond: Live city summary + AQI + Weather + 1 Eco Action";
    beginStep(5, "respond", "Respond", respondDetail);
    pushLine(
      5,
      `Answer parts: Advice + AQI + Weather + 1 Eco Action${alertRec ? " + alert consent question" : ""}${
        healthReminder ? " + health reminder" : ""
      }`
    );
    endStep(5);

    const structured: FinalAnswer = {
      kind: "live",
      advice: san.advice,
      aqi: aqiSnap,
      weather: weatherSnap,
      ecoAction,
      ecoActionImpact,
      ecoTipId,
      healthReminder,
      alertRecommended: !!alertRec,
      alertQuestion: alertRec?.question ?? null,
      alertReason: alertRec?.reason ?? null,
      fallback: ruleBased,
    };

    emit({
      type: "state",
      patch: {
        aqi,
        weather,
        aqiError: null,
        weatherError: null,
        suggestedAction: ecoAction,
        tipCategory: ecoTipId ? "air" : null,
        alertRecommendation: alertRec,
      },
    });
    emit({
      type: "message",
      message: makeMessage({
        content: buildLiveContent(structured),
        structured,
        meta: {
          model: llm?.model ?? null,
          tokens: llm?.usage.total ?? 0,
          fallback: ruleBased,
          modelFallback: llm?.fallback ?? false,
          tools: toolNames,
        },
      }),
    });
    return;
  }

  // Defensive fallback (should never be reached — tool data is validated above)
  beginStep(4, "process", "Process", "Unexpected state");
  endStep(4, { status: "error" });
  emit({
    type: "message",
    message: makeMessage({
      content: LIVE_UNAVAILABLE_MESSAGE,
      structured: {
        kind: "error",
        advice: `Something unexpected happened while collecting live data. ${LIVE_UNAVAILABLE_MESSAGE}`,
        aqi: null,
        weather: null,
        ecoAction: null,
        errorTitle: LIVE_UNAVAILABLE_MESSAGE,
      },
      meta: { error: true },
    }),
  });
}
