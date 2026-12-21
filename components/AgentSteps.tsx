"use client";

import { useEffect, useRef } from "react";
import { Brain, Check, Loader2, X } from "lucide-react";

import { useEcoStore } from "@/lib/store";
import type { AgentStep } from "@/lib/types";
import { cn } from "@/lib/utils";

const PLACEHOLDER_STEPS: Array<Pick<AgentStep, "id" | "key" | "title" | "detail">> = [
  { id: 1, key: "understand", title: "Understand Task", detail: "Intent, reply style & long-term memory check" },
  { id: 2, key: "decide", title: "Decide", detail: "Pick only the tools the question really needs" },
  { id: 3, key: "act", title: "Use Tool", detail: "get_live_weather() · get_air_quality() · get_eco_tip() · save_user_action()" },
  { id: 4, key: "process", title: "Process", detail: "NVIDIA LLM synthesis + health memory + safety filters" },
  { id: 5, key: "respond", title: "Respond", detail: "Advice + AQI + Weather + 1 Eco Action" },
];

function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

function lineStyle(line: string): string {
  const l = line.toLowerCase();
  if (l.startsWith("action:")) return "font-mono text-[10.5px] text-emerald-300/90";
  if (l.startsWith("observation:") && l.includes("error")) return "text-red-300";
  if (l.startsWith("observation:")) return "text-teal-200/90";
  if (l.startsWith("thought:")) return "text-emerald-50/70";
  if (l.startsWith("memory") || l.startsWith("long-term memory")) return "text-amber-200/85";
  if (l.startsWith("nvidia:") || l.startsWith("nvidia error")) return "text-sky-200/85";
  if (
    l.startsWith("guardrail") ||
    l.startsWith("safety filter:") ||
    l.startsWith("decision:") ||
    l.startsWith("fallback:") ||
    l.startsWith("planned actions") ||
    l.startsWith("health memory")
  ) {
    return "text-emerald-200/85";
  }
  return "text-muted-foreground";
}

function StepRow({ step, isLast }: { step: AgentStep; isLast: boolean }) {
  const active = step.status === "active";
  const done = step.status === "done";
  const error = step.status === "error";

  return (
    <li className="relative animate-fade-up pl-10">
      {!isLast && (
        <span
          className={cn(
            "absolute bottom-[-12px] left-[15px] top-9 w-px",
            done
              ? "bg-gradient-to-b from-emerald-500/35 to-emerald-500/10"
              : "bg-gradient-to-b from-emerald-500/15 to-emerald-500/5"
          )}
        />
      )}

      <span
        className={cn(
          "absolute left-0 top-0.5 flex h-8 w-8 items-center justify-center rounded-xl border text-[11px] font-semibold transition-all duration-300",
          active && "step-active-glow border-emerald-400/50 bg-emerald-500/15 text-emerald-200",
          done && "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
          error && "border-red-500/40 bg-red-500/10 text-red-300",
          !active && !done && !error && "border-white/10 bg-white/[0.03] text-muted-foreground"
        )}
      >
        {active && (
          <span className="absolute inset-0 rounded-xl border border-emerald-400/40 animate-pulse-ring" />
        )}
        {active ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : error ? (
          <X className="h-4 w-4" />
        ) : done ? (
          <Check className="h-4 w-4" />
        ) : (
          step.id
        )}
      </span>

      <div
        className={cn(
          "rounded-xl border px-3 py-2.5 transition-all duration-300",
          active && "border-emerald-500/25 bg-emerald-500/[0.06]",
          done && "border-white/[0.05] bg-white/[0.02]",
          error && "border-red-900/40 bg-red-950/15",
          !active && !done && !error && "border-white/[0.04] bg-white/[0.015]"
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="eyebrow shrink-0">Step {step.id}</span>
            <span className="text-[10px] text-muted-foreground/50">·</span>
            <span
              className={cn(
                "truncate text-xs font-semibold",
                active ? "text-emerald-200" : error ? "text-red-200" : "text-emerald-50/90"
              )}
            >
              {step.title}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {typeof step.durationMs === "number" && (
              <span className="font-mono text-[10px] text-muted-foreground/60">
                {formatDuration(step.durationMs)}
              </span>
            )}
            <span
              className={cn(
                "rounded-full border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider",
                active && "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
                done && "border-white/[0.06] bg-white/[0.03] text-muted-foreground",
                error && "border-red-500/30 bg-red-500/10 text-red-300"
              )}
            >
              {active ? "Running" : error ? "Blocked" : "Done"}
            </span>
          </div>
        </div>

        <div
          className={cn(
            "mt-1 text-xs leading-relaxed",
            active ? "text-emerald-50" : error ? "text-red-100/90" : "text-emerald-50/80"
          )}
        >
          {step.detail}
        </div>

        {step.lines && step.lines.length > 0 && (
          <ul className="mt-2 space-y-1 border-t border-white/[0.04] pt-2">
            {step.lines.map((line, i) => (
              <li
                key={`${i}-${line.slice(0, 16)}`}
                className={cn(
                  "flex animate-fade-up gap-1.5 text-[11px] leading-relaxed",
                  lineStyle(line)
                )}
              >
                <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-current opacity-60" />
                <span className="min-w-0 break-words">{line}</span>
              </li>
            ))}
          </ul>
        )}

        {active && (
          <div className="relative mt-2 h-px w-full overflow-hidden rounded-full bg-emerald-500/10">
            <div className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-emerald-400 to-transparent animate-step-scan" />
          </div>
        )}
      </div>
    </li>
  );
}

export function AgentSteps() {
  const steps = useEcoStore((s) => s.steps);
  const isThinking = useEcoStore((s) => s.isThinking);
  const listRef = useRef<HTMLDivElement | null>(null);

  // Follow the newest output while the agent is working.
  useEffect(() => {
    if (!isThinking || !listRef.current) return;
    listRef.current.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [steps, isThinking]);

  const hasSteps = steps.length > 0;
  const hasError = steps.some((s) => s.status === "error");
  const activeStep = steps.find((s) => s.status === "active");

  return (
    <section className="panel overflow-hidden">
      <div className="panel-header">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
            <Brain className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-display text-sm font-semibold text-emerald-50">Agent Thinking</h2>
            <p className="text-[11px] text-muted-foreground">ReAct loop · Thought → Action → Observation</p>
          </div>
        </div>
        {isThinking ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
            </span>
            Live
          </span>
        ) : hasSteps ? (
          <span
            className={cn(
              "rounded-full border px-2 py-1 text-[10px] font-semibold uppercase tracking-wider",
              hasError
                ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                : "border-emerald-500/25 bg-emerald-500/[0.07] text-emerald-300"
            )}
          >
            {hasError ? "Guarded" : "Complete"}
          </span>
        ) : (
          <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Idle
          </span>
        )}
      </div>

      <div ref={listRef} className="scroll-thin max-h-[640px] overflow-y-auto p-4">
        {!hasSteps && !isThinking && (
          <>
            <ol className="space-y-3">
              {PLACEHOLDER_STEPS.map((s, i) => (
                <li key={s.id} className="relative flex gap-3 pl-0">
                  {i < PLACEHOLDER_STEPS.length - 1 && (
                    <span className="absolute left-[15px] top-8 h-[calc(100%-12px)] w-px bg-gradient-to-b from-emerald-500/15 to-emerald-500/5" />
                  )}
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.02] text-[11px] font-semibold text-muted-foreground/70">
                    {s.id}
                  </span>
                  <div className="min-w-0 pb-1 pt-0.5">
                    <div className="text-xs font-semibold text-emerald-50/70">{s.title}</div>
                    <div className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground/70">{s.detail}</div>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-4 rounded-xl border border-dashed border-emerald-800/40 bg-emerald-950/20 px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
              Waiting for a task. Ask EcoPilot a question or tap a quick action and watch each
              reasoning step stream in live.
            </p>
          </>
        )}

        {(hasSteps || isThinking) && (
          <ol className="space-y-3">
            {steps
              .slice()
              .sort((a, b) => a.id - b.id)
              .map((step, idx, arr) => (
                <StepRow key={step.id} step={step} isLast={idx === arr.length - 1} />
              ))}
            {isThinking && !activeStep && (
              <li className="flex items-center gap-2 pl-10 text-[11px] text-muted-foreground">
                <span className="flex gap-1">
                  <span className="h-1.5 w-1.5 animate-soft-bounce rounded-full bg-emerald-400 [animation-delay:-0.2s]" />
                  <span className="h-1.5 w-1.5 animate-soft-bounce rounded-full bg-emerald-400 [animation-delay:-0.1s]" />
                  <span className="h-1.5 w-1.5 animate-soft-bounce rounded-full bg-emerald-400" />
                </span>
                Continuing the reasoning loop…
              </li>
            )}
          </ol>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t border-white/[0.05] px-4 py-3">
        <span className="eyebrow mr-1">ReAct</span>
        {["Thought", "Action", "Observation"].map((label, i) => (
          <span key={label} className="flex items-center gap-1.5">
            <span className="rounded-md border border-white/[0.06] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[10px] text-emerald-200/80">
              {label}
            </span>
            {i < 2 && <span className="text-[10px] text-muted-foreground/50">→</span>}
          </span>
        ))}
        <span className="ml-auto hidden text-[10px] text-muted-foreground/60 sm:inline">
          repeats until safe to answer
        </span>
      </div>
    </section>
  );
}
