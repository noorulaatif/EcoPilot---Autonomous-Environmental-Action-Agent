"use client";

import { BellRing, Check, Satellite, ShieldCheck, Stethoscope } from "lucide-react";

import { SAFETY_RULES } from "@/lib/safety";
import { useEcoStore } from "@/lib/store";

const RULE_ICONS = {
  "no-prescription": Stethoscope,
  "alert-consent": BellRing,
  "no-fake-aqi": Satellite,
} as const;

export function SafetyBox() {
  const alertLog = useEcoStore((s) => s.alertLog);

  return (
    <section className="panel overflow-hidden">
      <div className="panel-header">
        <div className="flex items-center gap-3">
          <span className="orb text-amber-100 [background:radial-gradient(120%_120%_at_25%_15%,rgba(253,230,138,0.25)_0%,transparent_55%),linear-gradient(180deg,rgba(245,158,11,0.16)_0%,rgba(28,20,4,0.55)_100%)]">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-display text-sm font-semibold tracking-tight text-emerald-50">
              Safety Guardrails
            </h2>
            <p className="text-[11px] text-muted-foreground">Hard-coded rules — not suggestions</p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-400/25 bg-emerald-400/[0.08] px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-emerald-200">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
          3 / 3 active
        </span>
      </div>

      <ul className="relative space-y-2.5 p-4">
        {/* Vault's subtle inner glow */}
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 top-0 h-40 w-40 rounded-full bg-amber-400/[0.06] blur-3xl"
        />
        {SAFETY_RULES.map((rule) => {
          const Icon = RULE_ICONS[rule.id];
          return (
            <li
              key={rule.id}
              className="group relative flex gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.022] p-3 shadow-tile transition-all duration-200 hover:border-emerald-400/20 hover:bg-emerald-950/30"
            >
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-300/20 bg-gradient-to-br from-amber-300/15 to-amber-500/[0.04] text-amber-200 shadow-tile">
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-emerald-50">{rule.title}</div>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                  {rule.description}
                </p>
              </div>
              <span
                className="mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                aria-hidden
              >
                <Check className="h-2.5 w-2.5" strokeWidth={3} />
              </span>
            </li>
          );
        })}
      </ul>

      <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] bg-white/[0.015] px-4 py-3">
        <p className="text-[10px] leading-relaxed text-muted-foreground/80">
          Enforced twice: system prompt + deterministic server-side filters.
        </p>
        <div className="shrink-0 text-right">
          <div className="font-mono text-[13px] font-semibold leading-none text-emerald-300">0</div>
          <div className="mt-1 text-[9px] uppercase tracking-[0.12em] text-muted-foreground/65">
            alerts w/o consent
          </div>
          {alertLog.length > 0 && (
            <div className="mt-1 text-[9px] text-emerald-300/70">
              {alertLog.length} logged with consent
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
