"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  Activity,
  AlertTriangle,
  BellRing,
  BookmarkPlus,
  Bot,
  CheckCheck,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Cpu,
  Droplets,
  Info,
  Leaf,
  MapPin,
  Send,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Stethoscope,
  Sun,
  Thermometer,
  Umbrella,
  User,
  Wind,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { decodeWeatherCode, formatClock, makeId, round1, type WeatherIconKey } from "@/lib/format";
import { useEcoStore } from "@/lib/store";
import { refreshApiStatus } from "@/lib/sync";
import type {
  AgentEvent,
  AqiSnapshot,
  AqiTone,
  ChatMessage,
  FinalAnswer,
  UserAction,
  WeatherSnapshot,
} from "@/lib/types";
import { cn } from "@/lib/utils";

// ─────────────────────────────────────────────────────────────────────────────
// Static config
// ─────────────────────────────────────────────────────────────────────────────

const WEATHER_ICONS: Record<WeatherIconKey, LucideIcon> = {
  sun: Sun,
  "cloud-sun": CloudSun,
  cloud: Cloud,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  snow: Snowflake,
  storm: CloudLightning,
};

const AQI_TONE: Record<
  AqiTone,
  { text: string; border: string; bg: string; pill: string; dot: string }
> = {
  green: {
    text: "text-emerald-300",
    border: "border-emerald-500/25",
    bg: "bg-emerald-500/[0.06]",
    pill: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
  },
  yellow: {
    text: "text-amber-300",
    border: "border-amber-500/25",
    bg: "bg-amber-500/[0.06]",
    pill: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
  },
  red: {
    text: "text-red-300",
    border: "border-red-500/30",
    bg: "bg-red-500/[0.06]",
    pill: "border-red-500/30 bg-red-500/10 text-red-300",
    dot: "bg-red-400",
  },
};

const KIND_LABEL: Record<FinalAnswer["kind"], string> = {
  live: "Live check",
  eco_tip: "Eco tip",
  general: "Answer",
  saved: "Action saved",
  alert: "Permission required",
  error: "Blocked",
};

const QUICK_ACTIONS: Array<{ label: string; message: string; icon: LucideIcon }> = [
  { label: "Check My City Now", message: "Check my city now", icon: Activity },
  { label: "Give Water Saving Tip", message: "Give me a water saving tip", icon: Droplets },
  { label: "Should I Go Outside?", message: "Should I go outside right now?", icon: Leaf },
];

const SAMPLE_PROMPTS: Array<{ label: string; message: string; tone: "emerald" | "amber" | "teal" }> = [
  {
    label: "Tenkasi la inniki veliya pogalama? Enakku asthma iruku",
    message: "Tenkasi la inniki veliya pogalama? Enakku asthma iruku",
    tone: "amber",
  },
  { label: "Should I go outside right now?", message: "Should I go outside right now?", tone: "emerald" },
  { label: "What can you do?", message: "What can you do?", tone: "teal" },
  { label: "Save this action: Plant a tree", message: "Save this action: Plant a tree", tone: "emerald" },
];

function normalizeAction(action: string): string {
  return action.trim().toLowerCase().replace(/\s+/g, " ");
}

// ─────────────────────────────────────────────────────────────────────────────
// Small presentational pieces
// ─────────────────────────────────────────────────────────────────────────────

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1">
      <span className="h-1.5 w-1.5 animate-soft-bounce rounded-full bg-emerald-400 [animation-delay:-0.2s]" />
      <span className="h-1.5 w-1.5 animate-soft-bounce rounded-full bg-emerald-400 [animation-delay:-0.1s]" />
      <span className="h-1.5 w-1.5 animate-soft-bounce rounded-full bg-emerald-400" />
    </span>
  );
}

function BotAvatar({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <span
      className={cn(
        "relative flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-200 via-emerald-400 to-teal-500 text-emerald-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_10px_24px_-10px_rgba(16,185,129,0.95)] ring-1 ring-emerald-300/40",
        size === "md" ? "h-9 w-9" : "h-8 w-8"
      )}
    >
      <Bot className={size === "md" ? "h-4 w-4" : "h-3.5 w-3.5"} strokeWidth={2.2} />
    </span>
  );
}

function AqiTile({ aqi }: { aqi: AqiSnapshot }) {
  const t = AQI_TONE[aqi.tone] ?? AQI_TONE.green;
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border px-3.5 py-3 shadow-tile",
        t.border,
        t.bg
      )}
    >
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full opacity-30 blur-2xl",
          t.dot
        )}
      />
      <div className="relative flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/85">
          <Activity className={cn("h-3 w-3", t.text)} /> AQI
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em]",
            t.pill
          )}
        >
          <span className={cn("h-1.5 w-1.5 animate-pulse rounded-full", t.dot)} /> Live
        </span>
      </div>
      <div className="relative mt-2 flex items-end gap-2.5">
        <span className={cn("font-display text-[32px] font-semibold leading-[0.9] tracking-tight", t.text)}>
          {aqi.value}
        </span>
        <span className="pb-0.5 text-[11px] font-medium leading-tight text-emerald-50/90">
          {aqi.category}
        </span>
      </div>
      <div className="relative mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-muted-foreground">
        <span>
          PM2.5 <span className="font-semibold text-emerald-50/90">{aqi.pm25}</span>
        </span>
        <span>
          PM10 <span className="font-semibold text-emerald-50/90">{aqi.pm10}</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3 w-3" /> {aqi.city}
        </span>
      </div>
    </div>
  );
}

function WeatherTile({ weather }: { weather: WeatherSnapshot }) {
  const codeInfo = decodeWeatherCode(weather.weatherCode);
  const Icon = WEATHER_ICONS[codeInfo.icon] ?? CloudSun;
  const rainChance =
    weather.rainProbability !== null ? `${weather.rainProbability}% chance` : "now";
  return (
    <div className="relative overflow-hidden rounded-2xl border border-teal-400/25 bg-[linear-gradient(135deg,rgba(45,212,191,0.11)_0%,rgba(20,184,166,0.03)_100%)] px-3.5 py-3 shadow-tile">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full bg-teal-400/20 blur-2xl"
      />
      <div className="relative flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/85">
          <CloudSun className="h-3 w-3 text-teal-300" /> Weather
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-teal-400/30 bg-teal-400/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-teal-200">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-teal-300" /> Live
        </span>
      </div>
      <div className="relative mt-2 flex items-center justify-between gap-2">
        <div className="flex items-end gap-2.5">
          <span className="font-display text-[32px] font-semibold leading-[0.9] tracking-tight text-teal-100">
            {round1(weather.tempC)}°
          </span>
          <span className="pb-0.5 text-[11px] font-medium leading-tight text-emerald-50/90">
            {codeInfo.label}
            <span className="block text-[10px] font-normal text-muted-foreground">
              Feels {round1(weather.feelsLikeC)}°C
            </span>
          </span>
        </div>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-teal-300/20 bg-teal-400/10 text-teal-100 shadow-tile">
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.6} />
        </span>
      </div>
      <div className="relative mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Droplets className="h-3 w-3 text-teal-300/80" /> {Math.round(weather.humidity)}%
        </span>
        <span className="inline-flex items-center gap-1">
          <Umbrella className="h-3 w-3 text-teal-300/80" /> {round1(weather.precipitationMm)} mm ·{" "}
          {rainChance}
        </span>
        <span className="inline-flex items-center gap-1">
          <Wind className="h-3 w-3 text-teal-300/80" /> {round1(weather.windSpeedKmh)} km/h
        </span>
      </div>
    </div>
  );
}

function MetaFooter({ message }: { message: ChatMessage }) {
  const meta = message.meta ?? {};
  const tools = meta.tools ?? [];
  const shortModel = meta.model ? meta.model.split("/").pop() : null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 border-t border-white/[0.06] pt-2.5 text-[10px] text-muted-foreground/70">
      <span className="inline-flex items-center gap-1 tabular-nums">{formatClock(message.createdAt)}</span>

      {tools.length > 0 && (
        <span
          className="inline-flex items-center gap-1 rounded-lg border border-white/[0.07] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[9.5px] text-emerald-200/75"
          title={`Tools called: ${tools.join(", ")}`}
        >
          <Wrench className="h-2.5 w-2.5" />
          {tools.join(" → ")}
        </span>
      )}

      {shortModel && (
        <span
          className="inline-flex items-center gap-1 rounded-lg border border-sky-400/20 bg-sky-400/[0.07] px-1.5 py-0.5 font-mono text-[9.5px] text-sky-200/80"
          title={`Model: ${meta.model}`}
        >
          <Cpu className="h-2.5 w-2.5" />
          {shortModel}
        </span>
      )}

      {typeof meta.tokens === "number" && meta.tokens > 0 && (
        <span className="font-mono text-[9.5px] text-muted-foreground/60">{meta.tokens} tok</span>
      )}

      {meta.modelFallback && (
        <span
          className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 text-[9.5px] font-medium text-amber-200/90"
          title="The requested NVIDIA model is retired; EcoPilot automatically answered with the fallback model."
        >
          auto-fallback model
        </span>
      )}

      {meta.fallback && (
        <span
          className="rounded-lg border border-violet-500/25 bg-violet-500/10 px-1.5 py-0.5 text-[9.5px] font-medium text-violet-200/85"
          title="The LLM reply was unavailable or broke a safety rule — a deterministic answer built only from tool data was used."
        >
          rule-based safe fallback
        </span>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Assistant answer card (Advice + AQI + Weather + 1 Eco Action)
// ─────────────────────────────────────────────────────────────────────────────

function AssistantAnswer({
  message,
  userActions,
  disabled,
  onSend,
  onAlertDecision,
}: {
  message: ChatMessage;
  userActions: UserAction[];
  disabled: boolean;
  onSend: (text: string) => void;
  onAlertDecision: (messageId: string, decision: "yes" | "no") => void;
}) {
  const a = message.structured as FinalAnswer;
  const meta = message.meta ?? {};
  const isError = meta.error || a.kind === "error";

  if (meta.notice) {
    return (
      <div className="flex justify-start gap-2.5">
        <BotAvatar size="sm" />
        <div className="max-w-[92%] rounded-2xl rounded-tl-lg border border-emerald-400/15 bg-[linear-gradient(180deg,rgba(15,41,31,0.6)_0%,rgba(5,19,14,0.7)_100%)] px-4 py-3 text-[12.5px] leading-relaxed text-emerald-50/90 shadow-tile">
          <div className="flex items-start gap-2">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-400/10 text-emerald-300/90">
              <Info className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <p>{message.content}</p>
              <MetaFooter message={message} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const saved = a.ecoAction
    ? userActions.find((u) => normalizeAction(u.action) === normalizeAction(a.ecoAction as string))
    : undefined;
  const savedStatus: "Pending" | "Done" | null = saved
    ? saved.status
    : a.kind === "saved" && a.ecoActionImpact && /done/i.test(a.ecoActionImpact)
      ? "Done"
      : a.kind === "saved" && a.ecoAction
        ? "Pending"
        : null;

  const alertOpen =
    !!a.alertRecommended &&
    !!a.alertQuestion &&
    meta.alertState !== "confirmed" &&
    meta.alertState !== "declined";

  return (
    <div className="flex min-w-0 gap-2.5">
      <BotAvatar />
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            "relative overflow-hidden rounded-[22px] rounded-tl-lg border p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.055),0_26px_60px_-36px_rgba(0,0,0,0.95)] sm:p-5",
            isError
              ? "border-red-900/55 bg-[linear-gradient(180deg,rgba(50,14,18,0.55)_0%,rgba(20,8,10,0.62)_100%)]"
              : "border-white/[0.075] bg-[linear-gradient(180deg,rgba(15,41,31,0.62)_0%,rgba(5,19,14,0.76)_100%)]"
          )}
        >
          {/* Top hairline highlight */}
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent to-transparent",
              isError ? "via-red-300/30" : "via-emerald-200/35"
            )}
          />

          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-display text-[13px] font-semibold tracking-tight text-emerald-50">EcoPilot</span>
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em]",
                  isError
                    ? "border-red-500/30 bg-red-500/10 text-red-300"
                    : a.kind === "alert"
                      ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
                      : a.kind === "saved"
                        ? "border-teal-400/30 bg-teal-400/10 text-teal-200"
                        : a.kind === "eco_tip"
                          ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
                          : "border-sky-400/25 bg-sky-400/10 text-sky-200"
                )}
              >
                {KIND_LABEL[a.kind]}
              </span>
            </div>
            {a.kind === "live" && (
              <span className="inline-flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_8px_2px_rgba(52,211,153,0.6)]" />
                Grounded in live tool observations
              </span>
            )}
          </div>

          {/* Error title */}
          {isError && a.errorTitle && (
            <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-red-900/50 bg-red-950/30 px-3 py-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-red-100">{a.errorTitle}</p>
                <p className="mt-0.5 text-[11px] text-red-200/65">
                  No numbers were guessed. EcoPilot only reports values observed from live tools.
                </p>
              </div>
            </div>
          )}

          {/* Advice */}
          <p
            className={cn(
              "mt-3 text-[14px] leading-[1.7]",
              isError ? "text-red-50/90" : "text-emerald-50/95"
            )}
          >
            {a.advice}
          </p>

          {/* Live data tiles */}
          {(a.aqi || a.weather) && (
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {a.aqi && <AqiTile aqi={a.aqi} />}
              {a.weather && <WeatherTile weather={a.weather} />}
            </div>
          )}

          {/* Health memory reminder */}
          {a.healthReminder && (
            <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-amber-400/20 bg-[linear-gradient(135deg,rgba(251,191,36,0.09)_0%,rgba(251,146,60,0.03)_100%)] px-3.5 py-2.5 shadow-tile">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-amber-300">
                <Stethoscope className="h-3.5 w-3.5" />
              </span>
              <p className="text-[11.5px] leading-relaxed text-amber-100/90">
                <span className="font-semibold text-amber-200">Health memory:</span>{" "}
                {a.healthReminder}
              </p>
            </div>
          )}

          {/* 1 Eco Action */}
          {a.ecoAction && (
            <div className="relative mt-3.5 overflow-hidden rounded-2xl border border-emerald-400/25 bg-[linear-gradient(135deg,rgba(16,185,129,0.16)_0%,rgba(16,185,129,0.05)_50%,rgba(20,184,166,0.1)_100%)] p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]">
              <div
                aria-hidden
                className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-emerald-400/15 blur-2xl"
              />
              <div className="relative flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-[0.18em] text-emerald-300/90">
                  <span className="flex h-5 w-5 items-center justify-center rounded-lg border border-emerald-300/30 bg-emerald-300/15">
                    <Leaf className="h-3 w-3" />
                  </span>
                  1 Eco Action
                </span>
                {savedStatus === "Done" && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                    <CheckCheck className="h-3 w-3" /> Completed
                  </span>
                )}
                {savedStatus === "Pending" && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                    Saved · Pending
                  </span>
                )}
              </div>
              <p className="relative mt-2 text-[13.5px] font-medium leading-snug text-emerald-50">
                {a.ecoAction}
              </p>
              {a.ecoActionImpact && (
                <p className="relative mt-1 text-[11px] leading-relaxed text-emerald-100/65">
                  {a.ecoActionImpact}
                </p>
              )}

              {savedStatus !== "Done" && (
                <div className="relative mt-3 flex flex-wrap items-center gap-2">
                  {!saved && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onSend(`Save this action: ${a.ecoAction}`)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.045] px-3 py-1.5 text-[11px] font-medium text-emerald-50 shadow-tile transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-300/40 hover:bg-emerald-900/40 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
                    >
                      <BookmarkPlus className="h-3.5 w-3.5 text-emerald-300" />
                      Save for later
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onSend(`Mark as done: ${a.ecoAction}`)}
                    className="sheen inline-flex items-center gap-1.5 rounded-xl border border-emerald-300/35 bg-gradient-to-b from-emerald-400/25 to-teal-500/15 px-3 py-1.5 text-[11px] font-semibold text-emerald-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_10px_22px_-14px_rgba(16,185,129,0.9)] transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-300/55 hover:from-emerald-400/35 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
                  >
                    <CheckCheck className="h-3.5 w-3.5 text-emerald-200" />
                    I did it
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Alert consent (inline) */}
          {alertOpen && a.alertQuestion && (
            <div className="mt-3.5 rounded-2xl border border-amber-400/30 bg-[linear-gradient(135deg,rgba(251,191,36,0.11)_0%,rgba(245,158,11,0.04)_100%)] p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-amber-300/30 bg-amber-400/10 text-amber-200 shadow-tile">
                  <BellRing className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-amber-50">{a.alertQuestion}</p>
                  {a.alertReason && (
                    <p className="mt-1 text-[11.5px] leading-relaxed text-amber-100/75">
                      {a.alertReason}
                    </p>
                  )}
                  <p className="mt-2 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-amber-100/65">
                    <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-amber-300/80" />
                    Nothing has been sent. EcoPilot waits for your explicit permission.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onAlertDecision(message.id, "yes")}
                      className="sheen inline-flex items-center gap-1.5 rounded-xl border border-amber-300/45 bg-gradient-to-b from-amber-300/30 to-amber-400/15 px-3 py-1.5 text-[11px] font-semibold text-amber-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.15),0_10px_22px_-14px_rgba(245,158,11,0.8)] transition-all duration-200 hover:-translate-y-0.5 hover:from-amber-300/40 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
                    >
                      <BellRing className="h-3.5 w-3.5" />
                      Yes, alert
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onAlertDecision(message.id, "no")}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.045] px-3 py-1.5 text-[11px] font-medium text-emerald-50/90 transition-colors hover:bg-white/[0.09] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      No, not now
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {meta.alertState === "confirmed" && (
            <div className="mt-3 flex items-start gap-2 rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.07] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-emerald-100/90">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
              You gave permission — alert recorded in the local demo alert log. No real SMS, call or
              email was sent.
            </div>
          )}
          {meta.alertState === "declined" && (
            <div className="mt-3 flex items-start gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-muted-foreground">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300/70" />
              You declined — no alert was sent.
            </div>
          )}

          <MetaFooter message={message} />
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Empty state
// ─────────────────────────────────────────────────────────────────────────────

function EmptyState({
  name,
  city,
  healthIssue,
  disabled,
  onSend,
}: {
  name: string;
  city: string;
  healthIssue: string;
  disabled: boolean;
  onSend: (text: string) => void;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-3 py-8 text-center">
      <div className="relative mb-5 flex h-20 w-20 items-center justify-center">
        <div aria-hidden className="absolute inset-0 -z-10 rounded-full bg-emerald-500/30 blur-2xl" />
        <div
          aria-hidden
          className="absolute inset-0 rounded-full border border-dashed border-emerald-300/25 animate-spin-slow"
        />
        <div aria-hidden className="absolute -inset-2.5 rounded-full border border-emerald-400/[0.08]" />
        <div className="flex h-14 w-14 items-center justify-center rounded-[20px] border border-emerald-300/35 bg-gradient-to-br from-emerald-300/30 via-emerald-400/15 to-teal-500/10 text-emerald-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_20px_44px_-14px_rgba(16,185,129,0.85)]">
          <Sparkles className="h-6 w-6" strokeWidth={1.7} />
        </div>
        <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-lime-300 shadow-[0_0_10px_2px_rgba(163,230,53,0.7)]" />
      </div>
      <span className="eyebrow mb-2">Your environmental copilot</span>
      <h2 className="balance font-display text-[24px] font-semibold tracking-tight text-emerald-50 sm:text-[28px]">
        Hi{name ? ` ${name}` : ""}, I&apos;m{" "}
        <span className="text-gradient-emerald font-serif text-[1.18em] font-normal italic">EcoPilot</span>.
      </h2>
      <p className="mt-2.5 max-w-md text-[13px] leading-relaxed text-muted-foreground">
        I don&apos;t just chat — I fetch <span className="text-emerald-100">live weather + AQI</span>,
        remember your health profile, apply <span className="text-emerald-100">safety guardrails</span>{" "}
        and turn every answer into <span className="text-emerald-100">one eco action</span>.
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
        <span className="chip">
          <MapPin className="h-3 w-3 text-emerald-400/80" /> {city || "Tenkasi"}
        </span>
        <span className="chip">
          <Stethoscope className="h-3 w-3 text-amber-300/80" /> {healthIssue} on file
        </span>
        <span className="chip">
          <Thermometer className="h-3 w-3 text-teal-300/80" /> Live tools connected
        </span>
      </div>

      <div className="mt-6 flex w-full max-w-xl flex-wrap items-center justify-center gap-2">
        {SAMPLE_PROMPTS.map((p) => (
          <button
            key={p.message}
            type="button"
            disabled={disabled}
            onClick={() => onSend(p.message)}
            className={cn(
              "group inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-left text-[11.5px] shadow-tile transition-all duration-200 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50",
              p.tone === "amber"
                ? "border-amber-400/25 bg-amber-400/[0.06] text-amber-100/90 hover:border-amber-300/50 hover:bg-amber-400/[0.12]"
                : p.tone === "teal"
                  ? "border-teal-400/25 bg-teal-400/[0.06] text-teal-100/90 hover:border-teal-300/50 hover:bg-teal-400/[0.12]"
                  : "border-emerald-400/25 bg-emerald-400/[0.06] text-emerald-100/90 hover:border-emerald-300/50 hover:bg-emerald-400/[0.12]"
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 shrink-0 rounded-full transition-transform group-hover:scale-125",
                p.tone === "amber" ? "bg-amber-300" : p.tone === "teal" ? "bg-teal-300" : "bg-emerald-300"
              )}
            />
            {p.label}
          </button>
        ))}
      </div>
      <p className="mt-5 max-w-md text-[11px] leading-relaxed text-muted-foreground/60">
        Tip: try the Tanglish prompt — EcoPilot replies in Tanglish and remembers “asthma” for every
        future answer.
      </p>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Chat component
// ─────────────────────────────────────────────────────────────────────────────

export function Chat() {
  const history = useEcoStore((s) => s.history);
  const isThinking = useEcoStore((s) => s.isThinking);
  const steps = useEcoStore((s) => s.steps);
  const name = useEcoStore((s) => s.name);
  const location = useEcoStore((s) => s.location);
  const healthIssue = useEcoStore((s) => s.health_issue);
  const emergencyContact = useEcoStore((s) => s.emergencyContact);
  const userActions = useEcoStore((s) => s.userActions);
  const activeModel = useEcoStore((s) => s.apiStatus.nvidia.activeModel);

  const [input, setInput] = useState("");
  const [pendingAlert, setPendingAlert] = useState<{
    messageId: string;
    question: string;
  } | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const inFlightRef = useRef(false);

  const activeStep = useMemo(() => {
    const sorted = steps.slice().sort((a, b) => a.id - b.id);
    return sorted.find((s) => s.status === "active") ?? sorted[sorted.length - 1] ?? null;
  }, [steps]);

  // Auto-scroll: smooth when a new message arrives, instant while steps stream.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [history.length]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !isThinking) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "auto" });
  }, [isThinking, activeStep?.id, activeStep?.status, activeStep?.detail, activeStep?.lines?.length]);

  // Auto-resize the composer.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [input]);

  const send = useCallback(async (raw: string) => {
    const text = raw.replace(/\s+/g, " ").trim().slice(0, 1000);
    if (!text || inFlightRef.current) return;

    const store = useEcoStore.getState();
    if (store.isThinking) return;

    inFlightRef.current = true;
    const userMessage: ChatMessage = {
      id: makeId("msg"),
      role: "user",
      content: text,
      createdAt: Date.now(),
    };
    // Snapshot short-term memory BEFORE appending the new message.
    const priorHistory = store.history.slice(-8).map((m) => ({
      role: m.role,
      content: m.content.slice(0, 700),
    }));

    store.addMessage(userMessage);
    store.setSteps([]);
    store.setThinking(true);
    setInput("");

    let gotMessage = false;
    let streamError = "";

    const handleEvent = (ev: AgentEvent) => {
      const cur = useEcoStore.getState();
      switch (ev.type) {
        case "step":
          cur.upsertStep(ev.step);
          break;
        case "state":
          cur.applyPatch(ev.patch);
          break;
        case "usage":
          cur.addUsage(ev.usage);
          break;
        case "message":
          cur.addMessage(ev.message);
          gotMessage = true;
          break;
        case "error":
          streamError = ev.error || "Something went wrong.";
          break;
        case "done":
        default:
          break;
      }
    };

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          profile: {
            name: store.name,
            city: store.location.trim() || "Tenkasi",
            health_issue: store.health_issue,
            emergency_contact: store.emergencyContact,
          },
          context: {
            history: priorHistory,
            userActions: store.userActions.map((a) => ({ action: a.action, status: a.status })),
            lastSuggestedAction: store.suggestedAction,
          },
        }),
      });

      if (!res.ok || !res.body) {
        throw new Error(`The agent endpoint returned HTTP ${res.status}.`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      const flushLine = (line: string) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        try {
          handleEvent(JSON.parse(trimmed) as AgentEvent);
        } catch {
          // Ignore a malformed line — the stream stays alive.
        }
      };

      // Read the NDJSON stream line by line: every line is one AgentEvent.
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newlineIdx = buffer.indexOf("\n");
        while (newlineIdx >= 0) {
          flushLine(buffer.slice(0, newlineIdx));
          buffer = buffer.slice(newlineIdx + 1);
          newlineIdx = buffer.indexOf("\n");
        }
      }
      buffer += decoder.decode();
      if (buffer.trim()) flushLine(buffer);

      if (!gotMessage) {
        const fallbackText =
          streamError ||
          "EcoPilot could not finish that request. Please try again in a moment.";
        useEcoStore.getState().addMessage({
          id: makeId("msg"),
          role: "assistant",
          content: fallbackText,
          createdAt: Date.now(),
          structured: {
            kind: "error",
            advice: fallbackText,
            aqi: null,
            weather: null,
            ecoAction: null,
            errorTitle: "Connection interrupted",
          },
          meta: { error: true },
        });
      }
    } catch (err) {
      const detail =
        err instanceof Error && err.message ? err.message : "Network request failed.";
      useEcoStore.getState().addMessage({
        id: makeId("msg"),
        role: "assistant",
        content: `${detail} Live data unavailable, try again.`,
        createdAt: Date.now(),
        structured: {
          kind: "error",
          advice: `${detail} Please check your connection and try again — EcoPilot never guesses AQI or weather values.`,
          aqi: null,
          weather: null,
          ecoAction: null,
          errorTitle: "Live data unavailable, try again.",
        },
        meta: { error: true },
      });
    } finally {
      inFlightRef.current = false;
      const cur = useEcoStore.getState();
      cur.setThinking(false);
      void refreshApiStatus();
      // Keep focus on the composer for fast follow-ups.
      window.setTimeout(() => textareaRef.current?.focus(), 30);
    }
  }, []);

  const handleAlertDecision = useCallback((messageId: string, decision: "yes" | "no") => {
    if (decision === "no") {
      useEcoStore.getState().markAlertState(messageId, "declined");
      toast.message("No alert sent", {
        description: "EcoPilot only acts on an alert with your explicit permission.",
      });
      return;
    }
    const a = useEcoStore.getState().history.find((m) => m.id === messageId)?.structured;
    setPendingAlert({
      messageId,
      question: a?.alertQuestion || "Should I alert your emergency contact?",
    });
  }, []);

  const confirmAlert = useCallback(() => {
    if (!pendingAlert) return;
    const st = useEcoStore.getState();
    const liveAqi = st.aqiStatus === "live" && st.aqi ? st.aqi.aqi : null;
    st.logAlert({
      contact: st.emergencyContact.trim() || "Not set — demo log only",
      city: st.location.trim() || "Tenkasi",
      aqi: liveAqi,
      healthIssue: st.health_issue,
      channel: "demo-local",
    });
    st.markAlertState(pendingAlert.messageId, "confirmed");
    st.addMessage({
      id: makeId("msg"),
      role: "assistant",
      content:
        "Alert logged with your permission in the local demo alert log (channel: demo-local). This is a demo — no real SMS, phone call or email was sent to anyone.",
      createdAt: Date.now(),
      meta: { notice: true, tools: ["log_alert (demo-local)"] },
    });
    setPendingAlert(null);
    toast.success("Alert logged locally (demo)", {
      description: "Recorded only after your explicit confirmation. No real message was sent.",
    });
  }, [pendingAlert]);

  const onComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(input);
    }
  };

  const hasMessages = history.length > 0;

  return (
    <section className="panel flex min-w-0 flex-col overflow-hidden">
      {/* Header */}
      <div className="panel-header">
        <div className="flex min-w-0 items-center gap-3">
          <BotAvatar />
          <div className="min-w-0">
            <h1 className="font-display text-sm font-semibold tracking-tight text-emerald-50">
              EcoPilot Agent
            </h1>
            <p className="truncate text-[11px] text-muted-foreground">
              ReAct agent · live tools · health memory · safety guardrails
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {activeModel && (
            <span
              className="hidden max-w-[150px] truncate rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 font-mono text-[10px] text-muted-foreground shadow-tile md:inline-flex min-[1600px]:max-w-[230px]"
              title={`Active NVIDIA model: ${activeModel}`}
            >
              {activeModel}
            </span>
          )}
          {isThinking ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-400/10 px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-emerald-200">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </span>
              Thinking
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.035] px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_2px_rgba(52,211,153,0.55)]" />
              Ready
            </span>
          )}
        </div>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        className="scroll-thin relative h-[520px] overflow-y-auto bg-[radial-gradient(120%_70%_at_50%_0%,rgba(16,185,129,0.055)_0%,transparent_60%)] px-3 py-4 sm:h-[560px] sm:px-5 sm:py-5"
        aria-label="Chat messages"
      >
        {!hasMessages && !isThinking ? (
          <EmptyState
            name={name.trim()}
            city={location}
            healthIssue={healthIssue}
            disabled={isThinking}
            onSend={(t) => void send(t)}
          />
        ) : (
          <div className="space-y-5">
            {history.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="flex animate-fade-up justify-end gap-2.5">
                  <div className="flex max-w-[86%] flex-col items-end sm:max-w-[78%]">
                    <div className="relative overflow-hidden rounded-[20px] rounded-br-md border border-emerald-300/30 bg-[linear-gradient(135deg,rgba(52,211,153,0.28)_0%,rgba(16,185,129,0.16)_48%,rgba(20,184,166,0.2)_100%)] px-3.5 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_16px_36px_-24px_rgba(16,185,129,0.95)]">
                      <div
                        aria-hidden
                        className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full bg-emerald-300/20 blur-2xl"
                      />
                      <p className="relative whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-emerald-50">
                        {m.content}
                      </p>
                    </div>
                    <span className="mt-1.5 flex items-center gap-1 pr-1 text-[10px] text-muted-foreground/55">
                      <User className="h-2.5 w-2.5" /> You · {formatClock(m.createdAt)}
                    </span>
                  </div>
                </div>
              ) : m.structured ? (
                <div key={m.id} className="animate-fade-up">
                  <AssistantAnswer
                    message={m}
                    userActions={userActions}
                    disabled={isThinking}
                    onSend={(t) => void send(t)}
                    onAlertDecision={handleAlertDecision}
                  />
                </div>
              ) : (
                <div key={m.id} className="flex animate-fade-up gap-2.5">
                  <BotAvatar />
                  <div className="min-w-0 flex-1">
                    <div className="relative overflow-hidden rounded-[22px] rounded-tl-lg border border-white/[0.075] bg-[linear-gradient(180deg,rgba(15,41,31,0.6)_0%,rgba(5,19,14,0.74)_100%)] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.055),0_22px_50px_-34px_rgba(0,0,0,0.95)]">
                      <p
                        className={cn(
                          "whitespace-pre-wrap break-words text-[13.5px] leading-relaxed",
                          m.meta?.error ? "text-red-100/90" : "text-emerald-50/95"
                        )}
                      >
                        {m.content}
                      </p>
                      <MetaFooter message={m} />
                    </div>
                  </div>
                </div>
              )
            )}

            {/* Live "thinking" bubble */}
            {isThinking && (
              <div className="flex animate-fade-up gap-2.5">
                <BotAvatar />
                <div className="min-w-0 flex-1">
                  <div className="relative inline-flex max-w-full flex-col gap-1.5 overflow-hidden rounded-[22px] rounded-tl-lg border border-emerald-400/25 bg-[linear-gradient(180deg,rgba(16,185,129,0.11)_0%,rgba(5,19,14,0.6)_100%)] px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_18px_40px_-28px_rgba(16,185,129,0.75)]">
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-300/60 to-transparent"
                    />
                    <div className="flex items-center gap-2 text-xs text-emerald-100/90">
                      <TypingDots />
                      <span className="font-medium">
                        {activeStep
                          ? `Step ${activeStep.id} · ${activeStep.title}`
                          : "Understanding your request…"}
                      </span>
                    </div>
                    {activeStep?.detail && (
                      <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                        {activeStep.detail}
                      </p>
                    )}
                    <div className="relative mt-1 h-px w-full overflow-hidden rounded-full bg-emerald-500/10">
                      <div className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-emerald-300/80 to-transparent animate-step-scan" />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="border-t border-white/[0.06] bg-[linear-gradient(180deg,rgba(4,16,11,0.35)_0%,rgba(4,16,11,0.7)_100%)] px-3 pb-3 pt-3.5 sm:px-5 sm:pb-4">
        {/* Quick action buttons */}
        <div className="mb-3 flex flex-wrap gap-2">
          {QUICK_ACTIONS.map((qa) => {
            const Icon = qa.icon;
            return (
              <button
                key={qa.label}
                type="button"
                disabled={isThinking}
                onClick={() => void send(qa.message)}
                className="group inline-flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-[linear-gradient(180deg,rgba(16,185,129,0.1)_0%,rgba(6,28,20,0.4)_100%)] px-3 py-1.5 text-[11.5px] font-medium text-emerald-100/90 shadow-tile transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-300/50 hover:bg-emerald-400/[0.14] hover:text-emerald-50 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
              >
                <Icon className="h-3.5 w-3.5 text-emerald-300 transition-transform duration-200 group-hover:scale-110" />
                {qa.label}
              </button>
            );
          })}
        </div>

        <div className="relative rounded-[20px] border border-white/[0.09] bg-[#03100b]/75 p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.04),inset_0_2px_10px_rgba(0,0,0,0.35),0_18px_40px_-30px_rgba(16,185,129,0.55)] transition-all duration-200 focus-within:border-emerald-400/55 focus-within:bg-[#04150e]/90 focus-within:shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_0_0_3px_rgba(52,211,153,0.12),0_20px_44px_-28px_rgba(16,185,129,0.8)]">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-emerald-300/30 to-transparent"
          />
          <Textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value.slice(0, 1000))}
            onKeyDown={onComposerKeyDown}
            placeholder="Ask EcoPilot..."
            rows={1}
            maxLength={1000}
            aria-label="Message EcoPilot"
            className="max-h-[140px] min-h-[44px] resize-none border-0 bg-transparent px-2.5 py-2 text-[13.5px] leading-relaxed shadow-none placeholder:text-muted-foreground/50 focus-visible:ring-0"
          />
          <div className="flex items-center justify-between gap-2 px-1.5 pb-0.5 pt-1">
            <span className="hidden items-center gap-1.5 text-[10px] text-muted-foreground/60 sm:inline-flex">
              <kbd className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9px] text-emerald-100/70">
                Enter
              </kbd>
              to send
              <span className="text-muted-foreground/35">·</span>
              <kbd className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9px] text-emerald-100/70">
                Shift+Enter
              </kbd>
              new line
            </span>
            <span className="text-[10px] tabular-nums text-muted-foreground/50 sm:hidden">
              {input.length}/1000
            </span>
            <Button
              type="button"
              size="sm"
              onClick={() => void send(input)}
              disabled={isThinking || !input.trim()}
              aria-label="Send message"
              className="ml-auto h-8 rounded-xl px-3.5"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </Button>
          </div>
        </div>
        <p className="mt-2.5 flex items-center justify-center gap-1.5 text-center text-[10px] leading-relaxed text-muted-foreground/55">
          <ShieldCheck className="h-3 w-3 shrink-0 text-emerald-400/60" />
          EcoPilot never prescribes medicine, never alerts without asking, and never invents AQI
          numbers.
        </p>
      </div>

      {/* Confirm dialog for the alert (explicit second step) */}
      <Dialog
        open={!!pendingAlert}
        onOpenChange={(open) => {
          if (!open) setPendingAlert(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-300/30 bg-gradient-to-br from-amber-300/20 to-amber-500/[0.04] text-amber-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_14px_32px_-16px_rgba(245,158,11,0.85)]">
              <BellRing className="h-5 w-5" />
            </div>
            <DialogTitle>Confirm: log an emergency alert?</DialogTitle>
            <DialogDescription>
              {pendingAlert?.question} EcoPilot never alerts anyone on its own — this only proceeds
              because you clicked “Yes, alert”.
            </DialogDescription>
          </DialogHeader>

          <div className="divide-y divide-white/[0.05] rounded-2xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-1 text-[12px] leading-relaxed text-emerald-50/90 shadow-tile">
            <div className="flex justify-between gap-3 py-2.5">
              <span className="text-muted-foreground">Contact</span>
              <span className="break-all text-right font-medium">
                {emergencyContact.trim() || "Not set — demo log only"}
              </span>
            </div>
            <div className="flex justify-between gap-3 py-2.5">
              <span className="text-muted-foreground">City</span>
              <span className="font-medium">{location || "Tenkasi"}</span>
            </div>
            <div className="flex justify-between gap-3 py-2.5">
              <span className="text-muted-foreground">Health memory</span>
              <span className="font-medium">{healthIssue}</span>
            </div>
          </div>

          <p className="flex items-start gap-2 rounded-2xl border border-amber-400/25 bg-[linear-gradient(135deg,rgba(251,191,36,0.1)_0%,rgba(245,158,11,0.03)_100%)] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-amber-100/85 shadow-tile">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
            Demo mode: this records an entry in your local alert log only. No real SMS, phone call or
            email will be sent.
          </p>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setPendingAlert(null)}>
              Cancel — don’t alert
            </Button>
            <Button type="button" variant="default" onClick={confirmAlert}>
              <BellRing className="h-4 w-4" />
              Confirm &amp; log alert
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
