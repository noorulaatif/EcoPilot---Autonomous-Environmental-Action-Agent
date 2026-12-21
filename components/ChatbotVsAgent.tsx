import { ArrowRight, Bot, Check, MessageSquare, Sparkles, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const AGENT_PIPELINE = ["Understand", "Decide", "Use Tool", "Process", "Respond", "Act"];

/**
 * "Chatbot vs Agent" explainer (Objective 1):
 * A chatbot only replies. EcoPilot is an agent — it decides, calls real tools,
 * processes the observations with an LLM under safety guardrails, and acts.
 */
export function ChatbotVsAgent({ className }: { className?: string }) {
  return (
    <section className={cn("panel overflow-hidden p-4 sm:p-5", className)}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <span className="orb">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-display text-sm font-semibold tracking-tight text-emerald-50">
              Chatbot vs Agent
            </h2>
            <p className="text-[11px] text-muted-foreground">
              A chatbot only replies. An <span className="font-serif text-[13px] italic text-emerald-200/90">agent</span> takes action.
            </p>
          </div>
        </div>
        <Badge variant="secondary" className="hidden border-white/[0.08] bg-white/[0.035] sm:inline-flex">
          <span className="h-1 w-1 rounded-full bg-emerald-400" />
          Objective 1 · Agent vs Chatbot
        </Badge>
      </div>

      <div className="grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr]">
        {/* ── Chatbot ─────────────────────────────────────────────────────── */}
        <div className="relative flex flex-col rounded-2xl border border-dashed border-white/[0.09] bg-white/[0.015] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-muted-foreground">
                <MessageSquare className="h-3.5 w-3.5" />
              </span>
              <span className="text-xs font-semibold text-emerald-50/75">Chatbot</span>
            </div>
            <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Replies only
            </span>
          </div>

          <div className="mt-3.5 flex-1 space-y-1.5 text-[11px]">
            <div className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-md border border-white/[0.06] bg-white/[0.04] px-3 py-1.5 text-muted-foreground">
              Should I go outside? I have asthma.
            </div>
            <div className="w-fit max-w-[94%] rounded-2xl rounded-bl-md border border-white/[0.05] bg-white/[0.02] px-3 py-1.5 text-muted-foreground/75">
              “Sorry, I can’t check live AQI or remember your health details.”
            </div>
          </div>

          <div className="mt-3.5 flex items-center gap-2 border-t border-white/[0.05] pt-2.5 text-[11px] text-muted-foreground/75">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-500/10 text-red-300/80">
              <X className="h-3 w-3" />
            </span>
            Text in, text out. No tools, no memory, no action.
          </div>
        </div>

        {/* ── Divider ─────────────────────────────────────────────────────── */}
        <div className="flex items-center justify-center md:flex-col">
          <span className="h-px flex-1 bg-gradient-to-r from-transparent via-white/10 to-transparent md:h-auto md:w-px md:flex-1 md:bg-gradient-to-b" />
          <span className="mx-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-emerald-400/30 bg-[#05140f] font-mono text-[10px] font-bold text-emerald-200 shadow-[0_0_24px_-4px_rgba(16,185,129,0.75),inset_0_1px_0_rgba(255,255,255,0.1)] md:mx-0 md:my-2">
            VS
          </span>
          <span className="h-px flex-1 bg-gradient-to-r from-transparent via-white/10 to-transparent md:h-auto md:w-px md:flex-1 md:bg-gradient-to-b" />
        </div>

        {/* ── Agent ───────────────────────────────────────────────────────── */}
        <div className="relative flex flex-col overflow-hidden rounded-2xl border border-emerald-400/25 bg-[linear-gradient(135deg,rgba(16,185,129,0.14)_0%,rgba(16,185,129,0.04)_45%,rgba(20,184,166,0.09)_100%)] p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_0_46px_-20px_rgba(16,185,129,0.85)]">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-emerald-400/[0.14] blur-2xl"
          />
          <div className="relative flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-xl border border-emerald-300/35 bg-gradient-to-br from-emerald-300/30 to-teal-400/15 text-emerald-100 shadow-[0_8px_18px_-10px_rgba(16,185,129,0.9)]">
                <Bot className="h-3.5 w-3.5" />
              </span>
              <span className="text-xs font-semibold text-emerald-50">EcoPilot Agent</span>
            </div>
            <span className="rounded-full border border-emerald-300/35 bg-emerald-300/15 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-emerald-100">
              Takes action
            </span>
          </div>

          <div className="relative mt-3.5 flex flex-1 flex-wrap content-start items-center gap-1">
            {AGENT_PIPELINE.map((step, i) => (
              <span key={step} className="flex items-center gap-1">
                <span
                  className={cn(
                    "rounded-lg border px-1.5 py-0.5 font-mono text-[10px] shadow-tile",
                    step === "Act"
                      ? "border-emerald-300/45 bg-emerald-300/20 text-emerald-50"
                      : "border-emerald-400/20 bg-[#04130d]/50 text-emerald-100/85"
                  )}
                >
                  {step}
                </span>
                {i < AGENT_PIPELINE.length - 1 && (
                  <ArrowRight
                    className={cn(
                      "h-2.5 w-2.5",
                      i === AGENT_PIPELINE.length - 2
                        ? "text-emerald-200/80"
                        : "text-emerald-400/40"
                    )}
                  />
                )}
              </span>
            ))}
          </div>

          <div className="relative mt-3.5 flex items-start gap-2 border-t border-white/[0.07] pt-2.5 text-[11px] leading-relaxed text-emerald-100/85">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-200">
              <Check className="h-3 w-3" />
            </span>
            <span>
              Fetches <span className="font-medium text-emerald-50">live weather + AQI</span>, remembers{" "}
              <span className="font-medium text-emerald-50">Asthma</span> forever, applies{" "}
              <span className="font-medium text-emerald-50">safety guardrails</span> and saves{" "}
              <span className="font-medium text-emerald-50">1 eco action</span>.
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
