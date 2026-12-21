// ─────────────────────────────────────────────────────────────────────────────
// EcoPilot – shared types (used by both server tools/agent and client store/UI)
// ─────────────────────────────────────────────────────────────────────────────

export type HealthIssue = "Asthma" | "Allergy" | "None";
export type ActionStatus = "Done" | "Pending";
export type AqiTone = "green" | "yellow" | "red";

/** User profile stored in long-term memory (localStorage + sent with every request). */
export interface UserProfile {
  name: string;
  city: string;
  health_issue: HealthIssue;
  emergency_contact?: string;
}

/** Result of the get_live_weather(city) tool (Open-Meteo, live). */
export interface WeatherResult {
  city: string;
  placeName: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
  temperatureC: number;
  apparentC: number;
  humidity: number;
  precipitationMm: number;
  rainProbability: number | null;
  weatherCode: number;
  condition: string;
  windSpeedKmh: number;
  tempMax: number | null;
  tempMin: number | null;
  observedAt: string;
  timezone?: string;
  source: "Open-Meteo";
}

/** Result of the get_air_quality(city) tool (Open-Meteo Air Quality / CAMS, live). */
export interface AirQualityResult {
  city: string;
  placeName: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
  aqi: number;
  category: string;
  tone: AqiTone;
  pm25: number;
  pm10: number;
  europeanAqi: number | null;
  observedAt: string;
  source: "Open-Meteo Air Quality (CAMS)";
}

/** Result of the get_eco_tip() tool (local eco_db.json). */
export interface EcoTip {
  id: string;
  category: string;
  title: string;
  tip: string;
  impact: string;
  emoji: string;
  source: "EcoPilot eco_db.json";
}

/** Result of the save_user_action(action) tool. */
export interface UserAction {
  id: string;
  action: string;
  status: ActionStatus;
  city?: string;
  createdAt: string;
  /** true when the record was written to the server-side JSON store (data/actions.json) */
  persisted?: boolean;
}

/** Structured card data attached to an assistant answer. */
export interface AqiSnapshot {
  value: number;
  category: string;
  tone: AqiTone;
  pm25: number;
  pm10: number;
  city: string;
  observedAt: string;
}

export interface WeatherSnapshot {
  tempC: number;
  feelsLikeC: number;
  humidity: number;
  precipitationMm: number;
  rainProbability: number | null;
  condition: string;
  weatherCode: number;
  windSpeedKmh: number;
  city: string;
  observedAt: string;
}

/** Final answer format: Advice + AQI + Weather + 1 Eco Action. */
export interface FinalAnswer {
  kind: "live" | "eco_tip" | "general" | "saved" | "alert" | "error";
  advice: string;
  aqi: AqiSnapshot | null;
  weather: WeatherSnapshot | null;
  ecoAction: string | null;
  ecoActionImpact?: string | null;
  ecoTipId?: string | null;
  healthReminder?: string | null;
  alertRecommended?: boolean;
  alertQuestion?: string | null;
  alertReason?: string | null;
  errorTitle?: string | null;
  fallback?: boolean;
}

export interface TokenUsage {
  prompt: number;
  completion: number;
  total: number;
  requests: number;
  model?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
  structured?: FinalAnswer;
  meta?: {
    model?: string | null;
    tokens?: number;
    /** true when the answer was produced by the rule-based safety fallback (no LLM) */
    fallback?: boolean;
    /** true when the requested NVIDIA model was unavailable and the auto-fallback answered */
    modelFallback?: boolean;
    error?: boolean;
    notice?: boolean;
    tools?: string[];
    alertState?: "open" | "confirmed" | "declined";
  };
}

export type StepKey = "understand" | "decide" | "act" | "process" | "respond";
export type StepStatus = "pending" | "active" | "done" | "error";

export interface AgentStep {
  id: number;
  key: StepKey;
  title: string;
  detail: string;
  lines?: string[];
  status: StepStatus;
  tool?: string;
  durationMs?: number;
  startedAt?: number;
}

export interface AlertRecommendation {
  recommended: boolean;
  question: string;
  reason: string;
}

export interface AlertLogEntry {
  id: string;
  createdAt: number;
  contact: string;
  city: string;
  aqi: number | null;
  healthIssue: HealthIssue;
  channel: "demo-local";
}

/** State patch streamed from the agent back into the Zustand store. */
export interface StatePatch {
  location?: string;
  health_issue?: HealthIssue;
  name?: string;
  aqi?: AirQualityResult;
  aqiError?: string | null;
  weather?: WeatherResult;
  weatherError?: string | null;
  userAction?: UserAction;
  suggestedAction?: string | null;
  tipCategory?: string | null;
  alertRecommendation?: AlertRecommendation | null;
  memoryNote?: string;
}

/** Events streamed as NDJSON from POST /api/chat */
export type AgentEvent =
  | { type: "step"; step: AgentStep }
  | { type: "state"; patch: StatePatch }
  | { type: "usage"; usage: { prompt: number; completion: number; total: number; model: string } }
  | { type: "message"; message: ChatMessage }
  | { type: "error"; error: string }
  | { type: "done" };

export interface ChatRequestBody {
  message: string;
  profile: UserProfile;
  context?: {
    history?: { role: "user" | "assistant"; content: string }[];
    userActions?: { action: string; status: ActionStatus }[];
    lastSuggestedAction?: string | null;
  };
}

export interface ApiStatusPayload {
  nvidia: {
    connected: boolean;
    requestedModel: string;
    activeModel: string | null;
    fallback: boolean;
    message: string;
  };
  openMeteo: { connected: boolean };
  airQuality: { connected: boolean };
  checkedAt: number;
}
