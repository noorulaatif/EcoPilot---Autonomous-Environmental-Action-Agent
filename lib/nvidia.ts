import "server-only";

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * EcoPilot – NVIDIA NIM client (OpenAI-compatible chat completions)
 * ─────────────────────────────────────────────────────────────────────────────
 * • Base URL : https://integrate.api.nvidia.com/v1  (env NVIDIA_API_BASE_URL)
 * • Model    : meta/llama-3.1-70b-instruct (env NVIDIA_MODEL) — requested first
 * • Key      : NVIDIA_API_KEY (server-side only, never sent to the browser)
 *
 * IMPORTANT – MODEL AVAILABILITY (verified live against the NVIDIA API):
 *   NVIDIA retired `meta/llama-3.1-70b-instruct` on 2026-08-26; the endpoint
 *   answers HTTP 410 Gone for that model. To keep the app working we ask for
 *   the requested model first, and if NVIDIA reports it unavailable we
 *   automatically fall back to a supported Llama-family replacement
 *   (`nvidia/nemotron-3.5-lightning-30b-a3b`) on the SAME endpoint/key.
 *   If NVIDIA ever restores the requested model for the account, it is picked
 *   up automatically. Override with NVIDIA_MODEL / NVIDIA_FALLBACK_MODEL.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export class NvidiaError extends Error {
  code: string;
  status?: number;
  constructor(code: string, message: string, status?: number) {
    super(message);
    this.name = "NvidiaError";
    this.code = code;
    this.status = status;
  }
}

export interface NvidiaUsage {
  prompt: number;
  completion: number;
  total: number;
}

export interface NvidiaChatResult {
  content: string;
  model: string;
  requestedModel: string;
  fallback: boolean;
  usage: NvidiaUsage;
}

export interface NvidiaMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

const DEFAULT_BASE_URL = "https://integrate.api.nvidia.com/v1";
const DEFAULT_REQUESTED_MODEL = "meta/llama-3.1-70b-instruct";
const DEFAULT_FALLBACK_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";
const EXTRA_FALLBACKS = ["meta/llama-3.3-70b-instruct", "nvidia/llama-3.3-nemotron-super-49b-v1.5"];

/** Models known to be "thinking" models — we disable hidden reasoning so the
 *  whole token budget goes to the visible, JSON-formatted answer. */
const THINKING_MODEL_PATTERNS = [
  /nemotron-3\.5/i,
  /nemotron-3/i,
  /qwen4/i,
  /glm-5/i,
  /kimi-k3/i,
  /minimax/i,
  /step-5/i,
];

export function getNvidiaBaseUrl(): string {
  return (process.env.NVIDIA_API_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "");
}

export function getRequestedModel(): string {
  return process.env.NVIDIA_MODEL?.trim() || DEFAULT_REQUESTED_MODEL;
}

export function getFallbackModel(): string {
  return process.env.NVIDIA_FALLBACK_MODEL?.trim() || DEFAULT_FALLBACK_MODEL;
}

export function getNvidiaApiKey(): string | null {
  const key = process.env.NVIDIA_API_KEY?.trim();
  return key && key.length > 8 ? key : null;
}

function requireKey(): string {
  const key = getNvidiaApiKey();
  if (!key) {
    throw new NvidiaError("NVIDIA_KEY_MISSING", "NVIDIA_API_KEY is not configured on the server.");
  }
  return key;
}

function isThinkingModel(model: string): boolean {
  return THINKING_MODEL_PATTERNS.some((re) => re.test(model));
}

function isUnavailableModelError(status: number, body: string): boolean {
  if (status === 404 || status === 410) return true;
  if (status === 400 || status === 422) {
    return /not found|not available|end of life|retired|does not exist|invalid model|gone|no longer/i.test(body);
  }
  return false;
}

// ─────────────────────────────────────────────────────────────────────────────
// Model discovery + active-model plan (cached)
// ─────────────────────────────────────────────────────────────────────────────

interface IdsCache {
  ids: string[] | null;
  ts: number;
  error?: NvidiaError;
}
let idsCache: IdsCache | null = null;
const IDS_TTL_OK = 5 * 60 * 1000;
const IDS_TTL_ERR = 15 * 1000;

async function loadModelIds(force = false): Promise<string[]> {
  if (!force && idsCache) {
    const ttl = idsCache.ids ? IDS_TTL_OK : IDS_TTL_ERR;
    if (Date.now() - idsCache.ts < ttl) {
      if (idsCache.ids) return idsCache.ids;
      if (idsCache.error) throw idsCache.error;
    }
  }
  const key = requireKey();
  let res: Response;
  try {
    res = await fetch(`${getNvidiaBaseUrl()}/models`, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(7000),
    });
  } catch (err) {
    const name = (err as Error)?.name;
    const e = new NvidiaError(
      name === "TimeoutError" || name === "AbortError" ? "NVIDIA_TIMEOUT" : "NVIDIA_UNREACHABLE",
      name === "TimeoutError" || name === "AbortError"
        ? "NVIDIA API timed out."
        : "NVIDIA API could not be reached."
    );
    idsCache = { ids: null, ts: Date.now(), error: e };
    throw e;
  }
  if (res.status === 401 || res.status === 403) {
    const e = new NvidiaError("NVIDIA_AUTH", "NVIDIA rejected the API key (invalid or unauthorised).", res.status);
    idsCache = { ids: null, ts: Date.now(), error: e };
    throw e;
  }
  if (!res.ok) {
    const e = new NvidiaError("NVIDIA_UPSTREAM", `NVIDIA model list returned HTTP ${res.status}.`, res.status);
    idsCache = { ids: null, ts: Date.now(), error: e };
    throw e;
  }
  let ids: string[] = [];
  try {
    const json = (await res.json()) as { data?: Array<{ id?: string }> };
    ids = Array.isArray(json?.data) ? json.data.map((m) => String(m?.id ?? "")).filter(Boolean) : [];
  } catch {
    ids = [];
  }
  idsCache = { ids, ts: Date.now() };
  return ids;
}

export interface ModelPlan {
  model: string;
  requestedModel: string;
  fallback: boolean;
  message: string;
  ts: number;
}

let planCache: ModelPlan | null = null;

async function resolveModelPlan(force = false): Promise<ModelPlan> {
  const requestedModel = getRequestedModel();
  const fallbackModel = getFallbackModel();
  if (!force && planCache && planCache.requestedModel === requestedModel && Date.now() - planCache.ts < IDS_TTL_OK) {
    return planCache;
  }

  let plan: ModelPlan;
  try {
    const ids = await loadModelIds(force);
    if (ids.includes(requestedModel)) {
      plan = { model: requestedModel, requestedModel, fallback: false, message: `${requestedModel} is active.`, ts: Date.now() };
    } else {
      const alt = [fallbackModel, ...EXTRA_FALLBACKS].find((m) => ids.includes(m));
      if (alt) {
        plan = {
          model: alt,
          requestedModel,
          fallback: alt !== requestedModel,
          message:
            alt !== requestedModel
              ? `${requestedModel} is no longer offered by NVIDIA for this account; auto-fallback to ${alt} is active.`
              : `${alt} is active.`,
          ts: Date.now(),
        };
      } else {
        plan = {
          model: requestedModel,
          requestedModel,
          fallback: false,
          message: `${requestedModel} is not listed in /models; will try it first, then ${fallbackModel}.`,
          ts: Date.now(),
        };
      }
    }
  } catch (err) {
    // If the models list is unreachable we still try the requested model first
    // inside chatCompletion(); auth errors are re-thrown so callers can report.
    if (err instanceof NvidiaError && (err.code === "NVIDIA_KEY_MISSING" || err.code === "NVIDIA_AUTH")) {
      throw err;
    }
    plan = {
      model: requestedModel,
      requestedModel,
      fallback: false,
      message: `Model list unavailable; trying ${requestedModel} with automatic fallback to ${fallbackModel}.`,
      ts: Date.now(),
    };
  }
  planCache = plan;
  return plan;
}

/** Health probe used by GET /api/status (never exposes the API key). */
export async function checkNvidiaStatus(): Promise<{
  connected: boolean;
  requestedModel: string;
  activeModel: string | null;
  fallback: boolean;
  message: string;
}> {
  const requestedModel = getRequestedModel();
  if (!getNvidiaApiKey()) {
    return {
      connected: false,
      requestedModel,
      activeModel: null,
      fallback: false,
      message: "NVIDIA_API_KEY is missing. Add it to .env.local (locally) or Vercel env vars.",
    };
  }
  try {
    const plan = await resolveModelPlan(true);
    return {
      connected: true,
      requestedModel: plan.requestedModel,
      activeModel: plan.model,
      fallback: plan.fallback,
      message: plan.message,
    };
  } catch (err) {
    const e = err as NvidiaError;
    let message = "NVIDIA API could not be reached.";
    if (e?.code === "NVIDIA_AUTH") message = "Invalid NVIDIA API key (401).";
    else if (e?.code === "NVIDIA_TIMEOUT") message = "NVIDIA API timed out.";
    else if (e?.code === "NVIDIA_UPSTREAM") message = "NVIDIA API returned an unexpected error.";
    return { connected: false, requestedModel, activeModel: null, fallback: false, message };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Chat completion (OpenAI-compatible)
// ─────────────────────────────────────────────────────────────────────────────

export interface ChatCompletionOptions {
  messages: NvidiaMessage[];
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  timeoutMs?: number;
}

interface RawChoice {
  message?: { content?: unknown; reasoning_content?: unknown };
  finish_reason?: string;
}

interface RawCompletion {
  choices?: RawChoice[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

/**
 * Calls POST {base}/v1/chat/completions with OpenAI-compatible payload.
 * Requests the brief's model first and transparently falls back when NVIDIA
 * reports it retired/unavailable. Never leaks the API key to the client.
 */
export async function chatCompletion(options: ChatCompletionOptions): Promise<NvidiaChatResult> {
  const key = requireKey();
  const requestedModel = getRequestedModel();
  const fallbackModel = getFallbackModel();
  const plan = await resolveModelPlan();

  const candidates = Array.from(
    new Set([plan.model, requestedModel, fallbackModel, ...EXTRA_FALLBACKS])
  );

  let lastError: NvidiaError | null = null;

  for (const model of candidates) {
    const body: Record<string, unknown> = {
      model,
      messages: options.messages,
      temperature: options.temperature ?? 0.3,
      top_p: options.topP ?? 0.9,
      max_tokens: options.maxTokens ?? 650,
      stream: false,
    };
    // Disable hidden reasoning traces on reasoning-capable models so the full
    // token budget produces the visible JSON answer (Nemotron 3.5 Lightning).
    if (isThinkingModel(model)) {
      body.chat_template_kwargs = { enable_thinking: false };
    }

    let res: Response;
    try {
      res = await fetch(`${getNvidiaBaseUrl()}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify(body),
        cache: "no-store",
        signal: AbortSignal.timeout(options.timeoutMs ?? 30000),
      });
    } catch (err) {
      const name = (err as Error)?.name;
      throw new NvidiaError(
        name === "TimeoutError" || name === "AbortError" ? "NVIDIA_TIMEOUT" : "NVIDIA_UNREACHABLE",
        name === "TimeoutError" || name === "AbortError"
          ? "NVIDIA API timed out."
          : "NVIDIA API could not be reached."
      );
    }

    if (res.status === 401 || res.status === 403) {
      throw new NvidiaError("NVIDIA_AUTH", "NVIDIA rejected the API key.", res.status);
    }

    if (!res.ok) {
      let errBody = "";
      try {
        errBody = await res.text();
      } catch {
        // ignore
      }
      if (isUnavailableModelError(res.status, errBody)) {
        lastError = new NvidiaError(
          "NVIDIA_MODEL_UNAVAILABLE",
          `Model ${model} is unavailable on NVIDIA (HTTP ${res.status}).`,
          res.status
        );
        continue; // ← automatic fallback to the next model
      }
      if (res.status === 429) {
        throw new NvidiaError("NVIDIA_RATE_LIMIT", "NVIDIA API rate limit reached. Try again shortly.", 429);
      }
      lastError = new NvidiaError(
        "NVIDIA_UPSTREAM",
        `NVIDIA API returned HTTP ${res.status}.`,
        res.status
      );
      continue;
    }

    let json: RawCompletion;
    try {
      json = (await res.json()) as RawCompletion;
    } catch {
      lastError = new NvidiaError("NVIDIA_BAD_JSON", "NVIDIA API returned an unreadable response.");
      continue;
    }

    const choice = json.choices?.[0];
    const content = typeof choice?.message?.content === "string" ? choice.message.content.trim() : "";
    if (!content) {
      lastError = new NvidiaError("NVIDIA_EMPTY", `Model ${model} returned an empty answer.`);
      continue;
    }

    // Remember which model actually answered (used by /api/status).
    planCache = {
      model,
      requestedModel,
      fallback: model !== requestedModel,
      message:
        model !== requestedModel
          ? `${requestedModel} is no longer offered by NVIDIA for this account; auto-fallback to ${model} is active.`
          : `${model} is active.`,
      ts: Date.now(),
    };

    return {
      content,
      model,
      requestedModel,
      fallback: model !== requestedModel,
      usage: {
        prompt: Number(json.usage?.prompt_tokens ?? 0) || 0,
        completion: Number(json.usage?.completion_tokens ?? 0) || 0,
        total:
          Number(json.usage?.total_tokens ?? 0) ||
          (Number(json.usage?.prompt_tokens ?? 0) || 0) + (Number(json.usage?.completion_tokens ?? 0) || 0),
      },
    };
  }

  throw lastError ?? new NvidiaError("NVIDIA_UNAVAILABLE", "No NVIDIA model could produce an answer.");
}
