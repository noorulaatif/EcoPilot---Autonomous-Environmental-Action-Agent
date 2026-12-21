"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Brain,
  HeartPulse,
  Leaf,
  MapPin,
  Menu,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

import { AQICard } from "@/components/AQICard";
import { AgentSteps } from "@/components/AgentSteps";
import { Chat } from "@/components/Chat";
import { ChatbotVsAgent } from "@/components/ChatbotVsAgent";
import { EcoScoreCard } from "@/components/EcoScoreCard";
import { SafetyBox } from "@/components/SafetyBox";
import { Sidebar, SidebarContent } from "@/components/Sidebar";
import { WeatherCard } from "@/components/WeatherCard";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useEcoStore } from "@/lib/store";
import { refreshApiStatus, syncLiveData } from "@/lib/sync";
import { cn } from "@/lib/utils";

export default function HomePage() {
  const hydrated = useEcoStore((s) => s.hydrated);
  const name = useEcoStore((s) => s.name);
  const location = useEcoStore((s) => s.location);
  const healthIssue = useEcoStore((s) => s.health_issue);
  const historyCount = useEcoStore((s) => s.history.length);
  const actionsCount = useEcoStore((s) => s.userActions.length);
  const aqiStatus = useEcoStore((s) => s.aqiStatus);
  const weatherStatus = useEcoStore((s) => s.weatherStatus);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [greeting, setGreeting] = useState("Hello");

  // ── 1. Rehydrate long-term memory from localStorage AFTER mount ────────────
  // The store uses `skipHydration: true`, so SSR markup and the first client
  // render always match. Persisted memory (profile, health issue, chats,
  // actions, cached snapshots) is loaded right here.
  useEffect(() => {
    let cancelled = false;
    Promise.resolve(useEcoStore.persist.rehydrate()).finally(() => {
      if (cancelled) return;
      useEcoStore.getState().setHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const h = new Date().getHours();
    setGreeting(
      h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"
    );
  }, []);

  // ── 2. Keep the AQI + Weather cards in sync with live tools ────────────────
  // Runs on load and whenever the city changes (debounced while typing).
  // /api/live calls the same server tools as the agent but spends zero tokens.
  useEffect(() => {
    if (!hydrated) return;
    if (!location.trim()) return;
    const timer = window.setTimeout(() => {
      void syncLiveData();
    }, 450);
    return () => window.clearTimeout(timer);
  }, [hydrated, location]);

  // ── 3. Probe API connectivity on load and every 2 minutes ──────────────────
  useEffect(() => {
    if (!hydrated) return;
    void refreshApiStatus();
    const interval = window.setInterval(() => void refreshApiStatus(), 120_000);
    return () => window.clearInterval(interval);
  }, [hydrated]);

  const refreshAll = useCallback(() => {
    void syncLiveData();
    void refreshApiStatus();
  }, []);

  const syncing = aqiStatus === "loading" || weatherStatus === "loading";
  const displayName = name.trim();

  return (
    <div className="relative min-h-screen overflow-x-clip bg-background">
      {/* Ambient emerald background */}
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-grid-emerald opacity-70 mask-fade-b" />
        <div className="absolute -left-48 -top-48 h-[520px] w-[520px] rounded-full bg-emerald-500/[0.14] blur-[130px]" />
        <div className="absolute right-[-12%] top-[18%] h-[460px] w-[460px] rounded-full bg-teal-500/[0.10] blur-[130px]" />
        <div className="absolute bottom-[-15%] left-[28%] h-[420px] w-[420px] rounded-full bg-lime-500/[0.06] blur-[130px]" />
      </div>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 flex items-center justify-between gap-3 border-b border-white/[0.06] bg-[#04100b]/85 px-4 py-2.5 backdrop-blur-xl lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-300 to-teal-500 text-emerald-950 shadow-[0_8px_20px_-8px_rgba(16,185,129,0.9)]">
            <Leaf className="h-4 w-4" strokeWidth={2.4} />
          </span>
          <div className="min-w-0 leading-tight">
            <div className="font-display text-base font-semibold tracking-tight text-emerald-50">
              Eco<span className="text-gradient-emerald">Pilot</span>
            </div>
            <div className="truncate text-[10px] text-muted-foreground">
              Autonomous Environmental Action Agent
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open profile, memory and API settings"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-800/60 bg-emerald-950/50 px-3 py-2 text-xs font-medium text-emerald-100 transition-colors hover:border-emerald-600/60 hover:bg-emerald-900/50"
        >
          <Menu className="h-4 w-4" />
          Memory
        </button>
      </header>

      <div className="mx-auto flex w-full max-w-[1600px]">
        {/* Desktop sidebar */}
        <Sidebar />

        {/* Main workspace */}
        <main className="min-w-0 flex-1 px-4 pb-10 pt-5 sm:px-6 lg:px-8 lg:pt-7">
          <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-5">
            {/* Greeting header */}
            <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0">
                <div className="eyebrow flex items-center gap-2">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  </span>
                  Autonomous Environmental Action Agent
                </div>
                <h1 className="mt-2 font-display text-[26px] font-semibold leading-tight tracking-tight text-emerald-50 sm:text-3xl lg:text-[34px]">
                  {greeting}
                  {displayName ? `, ${displayName}` : ""}.{" "}
                  <span className="text-gradient-emerald">Breathe smart today.</span>
                </h1>
                <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-muted-foreground sm:text-sm">
                  Ask once — EcoPilot plans the task, calls real weather &amp; AQI tools, checks
                  your health memory, applies safety guardrails and turns every answer into one eco
                  action.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                <span className="chip" title="City currently in memory">
                  <MapPin className="h-3 w-3 text-emerald-400/80" />
                  {location.trim() || "Tenkasi"}
                </span>
                <span className="chip" title="Health issue remembered for every future answer">
                  <HeartPulse className="h-3 w-3 text-amber-300/80" />
                  {healthIssue}
                </span>
                <span className="chip" title="Chat messages + saved eco actions in memory">
                  <Brain className="h-3 w-3 text-teal-300/80" />
                  {historyCount} msgs · {actionsCount} actions
                </span>
                <button
                  type="button"
                  onClick={refreshAll}
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-800/60 bg-emerald-950/40 px-3 py-1 text-[11px] font-medium text-emerald-100/90 transition-colors hover:border-emerald-600/60 hover:bg-emerald-900/50"
                >
                  <RefreshCw className={cn("h-3 w-3", syncing && "animate-spin")} />
                  {syncing ? "Syncing…" : "Refresh live"}
                </button>
              </div>
            </section>

            {/* Chatbot vs Agent (Objective 1) */}
            <ChatbotVsAgent />

            {/* Top cards: Live AQI · Live Weather · Eco Score */}
            {/* 3 columns only when wide enough (≥1400px) so cards never get cramped. */}
            <section
              aria-label="Live environmental overview"
              className="grid grid-cols-1 gap-4 md:grid-cols-2 min-[1400px]:grid-cols-3"
            >
              <AQICard />
              <WeatherCard />
              <div className="h-full md:col-span-2 min-[1400px]:col-span-1">
                <EcoScoreCard />
              </div>
            </section>

            {/* Chat + live Agent Thinking / Safety rail.
                Below 1400px the chat takes the full width and the Agent Thinking +
                Safety panels sit side by side underneath it. */}
            <div className="grid grid-cols-1 gap-5 min-[1400px]:grid-cols-12">
              <div className="min-w-0 min-[1400px]:col-span-8">
                <Chat />
              </div>
              <div className="grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2 min-[1400px]:col-span-4 min-[1400px]:grid-cols-1 min-[1400px]:content-start">
                <AgentSteps />
                <SafetyBox />
              </div>
            </div>

            <footer className="flex flex-col items-center justify-between gap-2 border-t border-white/[0.05] pt-5 text-center text-[11px] leading-relaxed text-muted-foreground/60 sm:flex-row sm:text-left">
              <p className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400/60" />
                EcoPilot · ReAct agent with live tools, long-term memory &amp; hard safety
                guardrails.
              </p>
              <p>Next.js 14 · NVIDIA NIM · Open-Meteo · Demo — not a medical device.</p>
            </footer>
          </div>
        </main>
      </div>

      {/* Mobile drawer: profile, state viewer, API status, tokens, actions, clear memory */}
      <Dialog open={drawerOpen} onOpenChange={setDrawerOpen}>
        <DialogContent
          hideClose
          aria-describedby={undefined}
          className="scroll-thin left-0 top-0 h-[100dvh] w-[90vw] max-w-[365px] translate-x-0 translate-y-0 gap-0 overflow-y-auto rounded-none rounded-r-3xl border-y-0 border-l-0 border-r border-emerald-800/50 bg-[#04100b] p-4 pt-5 shadow-2xl data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left"
        >
          <DialogTitle className="sr-only">EcoPilot profile, memory and settings</DialogTitle>
          <SidebarContent onClose={() => setDrawerOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
