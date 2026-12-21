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
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-display text-sm font-semibold text-emerald-50">Chatbot vs Agent</h2>
            <p className="text-[11px] text-muted-foreground">
              A chatbot only replies. An agent takes action.
            </p>
          </div>
        </div>
        <Badge variant="secondary" className="hidden sm:inline-flex">
          Objective 1 · Agent vs Chatbot
        </Badge>
      </div>

      <div className="grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr]">
        {/* ── Chatbot ─────────────────────────────────────────────────────── */}
        <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.015] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-muted-foreground">
                <MessageSquare className="h-3.5 w-3.5" />
              </span>
              <span className="text-xs font-semibold text-emerald-50/80">Chatbot</span>
            </div>
            <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Replies only
            </span>
          </div>

          <div className="mt-3 space-y-1.5 text-[11px]">
            <div className="ml-auto w-fit max-w-[85%] rounded-xl rounded-br-sm border border-white/[0.06] bg-white/[0.035] px-2.5 py-1.5 text-muted-foreground">
              Should I go outside? I have asthma.
            </div>
            <div className="w-fit max-w-[92%] rounded-xl rounded-bl-sm border border-white/[0.06] bg-white/[0.025] px-2.5 py-1.5 text-muted-foreground/80">
              “Sorry, I can’t check live AQI or remember your health details.”
            </div>
          </div>

          <div className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground/80">
            <X className="h-3.5 w-3.5 shrink-0 text-red-400/70" />
            Text in, text out. No tools, no memory, no action.
          </div>
        </div>

        {/* ── Divider ─────────────────────────────────────────────────────── */}
        <div className="flex items-center justify-center md:flex-col">
          <span className="h-px flex-1 bg-gradient-to-r from-transparent via-white/10 to-transparent md:h-auto md:w-px md:flex-1 md:bg-gradient-to-b" />
          <span className="mx-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-950 text-[10px] font-bold text-emerald-300 shadow-[0_0_20px_-4px_rgba(16,185,129,0.6)] md:my-2 md:mx-0">
            VS
          </span>
          <span className="h-px flex-1 bg-gradient-to-r from-transparent via-white/10 to-transparent md:h-auto md:w-px md:flex-1 md:bg-gradient-to-b" />
        </div>

        {/* ── Agent ───────────────────────────────────────────────────────── */}
        <div className="relative overflow-hidden rounded-xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/[0.12] via-emerald-500/[0.04] to-teal-500/[0.08] p-3.5 shadow-[0_0_40px_-18px_rgba(16,185,129,0.7)]">
          <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-emerald-400/10 blur-2xl" />
          <div className="relative flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-400/30 bg-emerald-400/15 text-emerald-200">
                <Bot className="h-3.5 w-3.5" />
              </span>
              <span className="text-xs font-semibold text-emerald-50">EcoPilot Agent</span>
            </div>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-200">
              Takes action
            </span>
          </div>

          <div className="relative mt-3 flex flex-wrap items-center gap-1">
            {AGENT_PIPELINE.map((step, i) => (
              <span key={step} className="flex items-center gap-1">
                <span
                  className={cn(
                    "rounded-md border px-1.5 py-0.5 font-mono text-[10px]",
                    step === "Act"
                      ? "border-emerald-400/40 bg-emerald-400/15 text-emerald-100"
                      : "border-emerald-500/20 bg-emerald-950/40 text-emerald-200/85"
                  )}
                >
                  {step}
                </span>
                {i < AGENT_PIPELINE.length - 1 &&
                  (i === AGENT_PIPELINE.length - 2 ? (
                    <ArrowRight className="h-2.5 w-2.5 text-emerald-400/60" />
                  ) : (
                    <ArrowRight className="h-2.5 w-2.5 text-emerald-500/40" />
                  ))}
              </span>
            ))}
          </div>

          <div className="relative mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-emerald-100/85">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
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

