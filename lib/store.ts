"use client";

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * EcoPilot – CLIENT STATE (Zustand + persist → localStorage)
 * ─────────────────────────────────────────────────────────────────────────────
 * Core state object required by the brief:
 *   { location, health_issue, lastAQI, lastWeather, history, userActions }
 * plus extended fields for live snapshots, agent steps, token usage & status.
 *
 * Short-term memory = `history` (chat history, persisted so reloads keep it).
 * Long-term memory  = profile + health_issue + userActions + alertLog
 *                     (localStorage via zustand/persist) and lib/eco_db.json.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { formatWeatherShort, makeId } from "./format";
import type {
  ActionStatus,
  AgentStep,
  AirQualityResult,
  AlertLogEntry,
  AlertRecommendation,
  ApiStatusPayload,
  ChatMessage,
  HealthIssue,
  StatePatch,
  TokenUsage,
  UserAction,
  WeatherResult,
} from "./types";

export type FetchStatus = "idle" | "loading" | "live" | "error";

export interface ApiStatusState {
  loading: boolean;
  loaded: boolean;
  nvidia: {
    connected: boolean;
    requestedModel: string;
    activeModel: string | null;
    fallback: boolean;
    message: string;
  };
  openMeteo: { connected: boolean };
  airQuality: { connected: boolean };
  checkedAt: number | null;
}

/** The exact core state object from the project brief. */
export interface CoreAgentState {
  location: string;
  health_issue: HealthIssue;
  lastAQI: number | null;
  lastWeather: string | null;
  history: ChatMessage[];
  userActions: UserAction[];
}

export interface EcoState extends CoreAgentState {
  // Long-term profile memory
  name: string;
  emergencyContact: string;

  // Live data snapshots (from tools)
  aqi: AirQualityResult | null;
  weather: WeatherResult | null;
  aqiStatus: FetchStatus;
  weatherStatus: FetchStatus;
  aqiError: string | null;
  weatherError: string | null;

  // Agent runtime (transient)
  steps: AgentStep[];
  isThinking: boolean;
  hydrated: boolean;

  // Telemetry
  tokenUsage: TokenUsage;
  apiStatus: ApiStatusState;

  // Agent suggestions + safety consent log
  suggestedAction: string | null;
  alertRecommendation: AlertRecommendation | null;
  alertLog: AlertLogEntry[];

  // ── Actions ───────────────────────────────────────────────────────────────
  setHydrated: (v: boolean) => void;
  setProfile: (patch: Partial<Pick<EcoState, "name" | "location" | "health_issue" | "emergencyContact">>) => void;
  setLocation: (city: string) => void;
  setHealthIssue: (issue: HealthIssue) => void;
  addMessage: (message: ChatMessage) => void;
  updateMessage: (id: string, patch: Partial<ChatMessage>) => void;
  markAlertState: (messageId: string, alertState: "confirmed" | "declined") => void;

  setSteps: (steps: AgentStep[]) => void;
  upsertStep: (step: AgentStep) => void;
  setThinking: (v: boolean) => void;

  addUsage: (usage: { prompt: number; completion: number; total: number; model: string }) => void;
  setApiStatusLoading: () => void;
  setApiStatus: (payload: ApiStatusPayload) => void;
  setApiStatusError: () => void;

  applyPatch: (patch: StatePatch) => void;
  setAqiResult: (aqi: AirQualityResult) => void;
  setWeatherResult: (weather: WeatherResult) => void;
  setDataStatus: (kind: "aqi" | "weather", status: FetchStatus, error?: string | null) => void;

  toggleActionStatus: (id: string) => void;
  removeUserAction: (id: string) => void;
  logAlert: (entry: Omit<AlertLogEntry, "id" | "createdAt">) => AlertLogEntry;

  clearMemory: () => void;
}

const DEFAULT_API_STATUS: ApiStatusState = {
  loading: false,
  loaded: false,
  nvidia: {
    connected: false,
    requestedModel: "meta/llama-3.1-70b-instruct",
    activeModel: null,
    fallback: false,
    message: "Not checked yet.",
  },
  openMeteo: { connected: false },
  airQuality: { connected: false },
  checkedAt: null,
};

const INITIAL_CORE: CoreAgentState = {
  location: "Tenkasi",
  health_issue: "Asthma",
  lastAQI: 142,
  lastWeather: "32°C",
  history: [],
  userActions: [],
};

const INITIAL_TRANSIENT = {
  name: "",
  emergencyContact: "",
  aqi: null as AirQualityResult | null,
  weather: null as WeatherResult | null,
  aqiStatus: "idle" as FetchStatus,
  weatherStatus: "idle" as FetchStatus,
  aqiError: null as string | null,
  weatherError: null as string | null,
  steps: [] as AgentStep[],
  isThinking: false,
  tokenUsage: { prompt: 0, completion: 0, total: 0, requests: 0, model: undefined } as TokenUsage,
  suggestedAction: null as string | null,
  alertRecommendation: null as AlertRecommendation | null,
  alertLog: [] as AlertLogEntry[],
};

export const useEcoStore = create<EcoState>()(
  persist(
    (set, get) => ({
      ...INITIAL_CORE,
      ...INITIAL_TRANSIENT,
      hydrated: false,
      apiStatus: DEFAULT_API_STATUS,

      setHydrated: (v) => set({ hydrated: v }),

      setProfile: (patch) =>
        set((s) => ({
          name: patch.name !== undefined ? patch.name : s.name,
          location: patch.location !== undefined ? patch.location : s.location,
          health_issue: patch.health_issue !== undefined ? patch.health_issue : s.health_issue,
          emergencyContact:
            patch.emergencyContact !== undefined ? patch.emergencyContact : s.emergencyContact,
        })),

      setLocation: (city) => set({ location: city }),
      setHealthIssue: (issue) => set({ health_issue: issue }),

      addMessage: (message) =>
        set((s) => ({ history: [...s.history, message].slice(-80) })),

      updateMessage: (id, patch) =>
        set((s) => ({
          history: s.history.map((m) =>
            m.id === id
              ? { ...m, ...patch, meta: { ...m.meta, ...(patch.meta ?? {}) } }
              : m
          ),
        })),

      markAlertState: (messageId, alertState) =>
        set((s) => ({
          alertRecommendation: null,
          history: s.history.map((m) =>
            m.id === messageId ? { ...m, meta: { ...m.meta, alertState } } : m
          ),
        })),

      setSteps: (steps) => set({ steps }),
      upsertStep: (step) =>
        set((s) => {
          const idx = s.steps.findIndex((st) => st.id === step.id);
          if (idx === -1) {
            return { steps: [...s.steps, step].sort((a, b) => a.id - b.id) };
          }
          const next = [...s.steps];
          next[idx] = step;
          return { steps: next };
        }),
      setThinking: (v) => set({ isThinking: v }),

      addUsage: (u) =>
        set((s) => ({
          tokenUsage: {
            prompt: s.tokenUsage.prompt + (u.prompt || 0),
            completion: s.tokenUsage.completion + (u.completion || 0),
            total: s.tokenUsage.total + (u.total || 0),
            requests: s.tokenUsage.requests + 1,
            model: u.model || s.tokenUsage.model,
          },
        })),

      setApiStatusLoading: () =>
        set((s) => ({ apiStatus: { ...s.apiStatus, loading: true } })),

      setApiStatus: (payload) =>
        set({
          apiStatus: {
            loading: false,
            loaded: true,
            nvidia: payload.nvidia,
            openMeteo: payload.openMeteo,
            airQuality: payload.airQuality,
            checkedAt: payload.checkedAt,
          },
        }),

      setApiStatusError: () =>
        set((s) => ({
          apiStatus: {
            ...s.apiStatus,
            loading: false,
            loaded: true,
            nvidia: {
              ...s.apiStatus.nvidia,
              connected: false,
              message: "Status check failed — server not reachable.",
            },
            openMeteo: { connected: false },
            airQuality: { connected: false },
          },
        })),

      applyPatch: (patch) =>
        set((s) => {
          const next: Partial<EcoState> = {};

          if (patch.location) next.location = patch.location;
          if (patch.health_issue) next.health_issue = patch.health_issue;
          if (patch.name !== undefined) next.name = patch.name;

          if (patch.aqi) {
            next.aqi = patch.aqi;
            next.lastAQI = patch.aqi.aqi;
            next.aqiStatus = "live";
            next.aqiError = null;
          } else if (patch.aqiError !== undefined) {
            if (patch.aqiError) {
              next.aqiStatus = "error";
              next.aqiError = patch.aqiError;
            } else {
              next.aqiError = null;
            }
          }

          if (patch.weather) {
            next.weather = patch.weather;
            next.lastWeather = formatWeatherShort(patch.weather);
            next.weatherStatus = "live";
            next.weatherError = null;
          } else if (patch.weatherError !== undefined) {
            if (patch.weatherError) {
              next.weatherStatus = "error";
              next.weatherError = patch.weatherError;
            } else {
              next.weatherError = null;
            }
          }

          if (patch.userAction) {
            const ua = patch.userAction;
            const idx = s.userActions.findIndex(
              (a) => a.id === ua.id || a.action.toLowerCase() === ua.action.toLowerCase()
            );
            const nextActions = [...s.userActions];
            if (idx >= 0) nextActions[idx] = ua;
            else nextActions.unshift(ua);
            next.userActions = nextActions.slice(0, 50);
          }

          if (patch.suggestedAction !== undefined) next.suggestedAction = patch.suggestedAction;
          if (patch.alertRecommendation !== undefined) next.alertRecommendation = patch.alertRecommendation;

          return next;
        }),

      setAqiResult: (aqi) =>
        set({
          aqi,
          lastAQI: aqi.aqi,
          aqiStatus: "live",
          aqiError: null,
        }),

      setWeatherResult: (weather) =>
        set({
          weather,
          lastWeather: formatWeatherShort(weather),
          weatherStatus: "live",
          weatherError: null,
        }),

      setDataStatus: (kind, status, error) =>
        set(() =>
          kind === "aqi"
            ? { aqiStatus: status, aqiError: error ?? null }
            : { weatherStatus: status, weatherError: error ?? null }
        ),

      toggleActionStatus: (id) =>
        set((s) => ({
          userActions: s.userActions.map((a) =>
            a.id === id ? { ...a, status: (a.status === "Done" ? "Pending" : "Done") as ActionStatus } : a
          ),
        })),

      removeUserAction: (id) =>
        set((s) => ({ userActions: s.userActions.filter((a) => a.id !== id) })),

      logAlert: (entry) => {
        const full: AlertLogEntry = {
          ...entry,
          id: makeId("alert"),
          createdAt: Date.now(),
        };
        set((s) => ({ alertLog: [full, ...s.alertLog].slice(0, 20) }));
        return full;
      },

      clearMemory: () => {
        const apiStatus = get().apiStatus;
        set({
          ...INITIAL_CORE,
          ...INITIAL_TRANSIENT,
          // keep fresh objects (avoid sharing mutated arrays/objects)
          history: [],
          userActions: [],
          steps: [],
          alertLog: [],
          tokenUsage: { prompt: 0, completion: 0, total: 0, requests: 0, model: undefined },
          apiStatus,
        });
      },
    }),
    {
      name: "ecopilot-memory-v1",
      version: 1,
      // Hydrate manually after mount so SSR markup and first client render
      // always match (no hydration mismatch).
      skipHydration: true,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        location: s.location,
        health_issue: s.health_issue,
        lastAQI: s.lastAQI,
        lastWeather: s.lastWeather,
        history: s.history,
        userActions: s.userActions,
        name: s.name,
        emergencyContact: s.emergencyContact,
        aqi: s.aqi,
        weather: s.weather,
        tokenUsage: s.tokenUsage,
        suggestedAction: s.suggestedAction,
        alertLog: s.alertLog,
      }),
    }
  )
);

/** Selector returning the exact core state object shown in the Live State Viewer. */
export function selectCoreState(s: EcoState): CoreAgentState {
  return {
    location: s.location,
    health_issue: s.health_issue,
    lastAQI: s.lastAQI,
    lastWeather: s.lastWeather,
    history: s.history,
    userActions: s.userActions,
  };
}
