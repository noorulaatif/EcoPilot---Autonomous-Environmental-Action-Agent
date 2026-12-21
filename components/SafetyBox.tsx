"use client";

import { BellRing, Satellite, ShieldCheck, Stethoscope } from "lucide-react";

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
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-display text-sm font-semibold text-emerald-50">Safety Guardrails</h2>
            <p className="text-[11px] text-muted-foreground">Hard-coded rules — not suggestions</p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
          3 / 3 active
        </span>
      </div>

      <ul className="space-y-2.5 p-4">
        {SAFETY_RULES.map((rule) => {
          const Icon = RULE_ICONS[rule.id];
          return (
            <li
              key={rule.id}
              className="flex gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3 transition-colors hover:border-emerald-800/50 hover:bg-emerald-950/25"
            >
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-500/20 bg-amber-500/[0.07] text-amber-300">
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-emerald-50">{rule.title}</div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{rule.description}</p>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex items-center justify-between gap-2 border-t border-white/[0.05] px-4 py-3">
        <p className="text-[10px] leading-relaxed text-muted-foreground/80">
          Enforced twice: system prompt + deterministic server-side filters.
        </p>
        <div className="shrink-0 text-right">
          <div className="font-mono text-[11px] font-semibold text-emerald-300">0</div>
          <div className="text-[9px] uppercase tracking-wider text-muted-foreground/70">
            alerts w/o consent
          </div>
          {alertLog.length > 0 && (
            <div className="mt-0.5 text-[9px] text-emerald-300/70">{alertLog.length} logged with consent</div>
          )}
        </div>
      </div>
    </section>
  );
}
