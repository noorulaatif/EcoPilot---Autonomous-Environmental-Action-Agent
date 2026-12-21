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
    <div className="relative min-h-screen overflow-x-clip">
      {/* ── Aurora observatory backdrop ────────────────────────────────────── */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#030d09]"
      >
        {/* Layered drifting aurora */}
        <div className="absolute -left-[16%] -top-[26%] h-[680px] w-[680px] rounded-full bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.34)_0%,rgba(16,185,129,0.09)_44%,transparent_70%)] animate-aurora" />
        <div className="absolute -right-[18%] top-[2%] h-[760px] w-[760px] rounded-full bg-[radial-gradient(circle_at_center,rgba(45,212,191,0.24)_0%,rgba(20,184,166,0.07)_46%,transparent_72%)] animate-aurora-slow" />
        <div className="absolute bottom-[-26%] left-[18%] h-[640px] w-[640px] rounded-full bg-[radial-gradient(circle_at_center,rgba(163,230,53,0.13)_0%,rgba(163,230,53,0.035)_48%,transparent_72%)] animate-aurora [animation-delay:-8s]" />
        <div className="absolute left-[38%] top-[36%] h-[460px] w-[460px] rounded-full bg-[radial-gradient(circle_at_center,rgba(52,211,153,0.12)_0%,transparent_70%)] animate-aurora-slow [animation-delay:-16s]" />
        {/* Fine architectural grid, faded from the top */}
        <div className="absolute inset-0 bg-grid-emerald opacity-60 [mask-image:radial-gradient(ellipse_85%_62%_at_50%_0%,black_18%,transparent_86%)] [-webkit-mask-image:radial-gradient(ellipse_85%_62%_at_50%_0%,black_18%,transparent_86%)]" />
        {/* Top spotlight */}
        <div className="absolute inset-x-0 top-0 h-[600px] bg-[radial-gradient(ellipse_62%_100%_at_50%_0%,rgba(52,211,153,0.14)_0%,transparent_72%)]" />
        {/* Film grain */}
        <div className="absolute inset-0 bg-noise opacity-[0.035] mix-blend-soft-light" />
        {/* Soft vignette */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_125%_95%_at_50%_38%,transparent_52%,rgba(1,7,5,0.7)_100%)]" />
      </div>

      {/* ── Mobile top bar ─────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 flex items-center justify-between gap-3 border-b border-white/[0.06] bg-[#030f0a]/80 px-4 py-2.5 shadow-[0_18px_40px_-30px_rgba(0,0,0,0.95)] backdrop-blur-2xl lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-200 via-emerald-400 to-teal-500 text-emerald-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_10px_24px_-10px_rgba(16,185,129,0.95)]">
            <Leaf className="h-4 w-4" strokeWidth={2.4} />
            <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border-2 border-[#030f0a] bg-lime-300" />
          </span>
          <div className="min-w-0 leading-tight">
            <div className="font-display text-[17px] font-semibold tracking-tight text-emerald-50">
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
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-400/25 bg-[linear-gradient(180deg,rgba(16,185,129,0.14)_0%,rgba(6,28,20,0.5)_100%)] px-3 py-2 text-xs font-medium text-emerald-100 shadow-tile transition-all duration-200 hover:border-emerald-300/45 hover:bg-emerald-400/[0.14]"
        >
          <Menu className="h-4 w-4 text-emerald-300" />
          Memory
        </button>
      </header>

      <div className="mx-auto flex w-full max-w-[1600px]">
        {/* Desktop sidebar */}
        <Sidebar />

        {/* Main workspace */}
        <main className="min-w-0 flex-1 px-4 pb-12 pt-6 sm:px-6 lg:px-8 lg:pt-9">
          <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-5 sm:gap-6">
            {/* ── Hero / greeting header (first <section> inside <main>) ───── */}
            <section className="relative flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
              <div className="min-w-0">
                <div className="eyebrow inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/[0.055] px-3 py-1.5 text-emerald-200/85 shadow-tile">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  </span>
                  Autonomous Environmental Action Agent
                </div>
                <h1 className="mt-4 font-display text-[30px] font-semibold leading-[1.1] tracking-tight text-emerald-50 sm:text-[38px] lg:text-[44px]">
                  {greeting}
                  {displayName ? `, ${displayName}` : ""}.{" "}
                  <span className="text-gradient-emerald font-serif text-[1.12em] font-normal italic tracking-[-0.01em]">
                    Breathe smarter today.
                  </span>
                </h1>
                <p className="mt-3.5 max-w-2xl text-[13.5px] leading-relaxed text-muted-foreground sm:text-[14.5px]">
                  Ask once — EcoPilot plans the task, calls real weather &amp; AQI tools, checks
                  your health memory, applies safety guardrails and turns every answer into one eco
                  action.
                </p>
              </div>

              {/* Command deck */}
              <div className="flex shrink-0 flex-col gap-2.5 self-start rounded-[22px] border border-white/[0.07] bg-white/[0.022] p-3 shadow-tile xl:self-end">
                <div className="flex flex-wrap items-center gap-1.5 xl:justify-end">
                  <span className="chip" title="City currently in memory">
                    <MapPin className="h-3 w-3 text-emerald-400/80" />
                    {location.trim() || "Tenkasi"}
                  </span>
                  <span
                    className="chip"
                    title="Health issue remembered for every future answer"
                  >
                    <HeartPulse className="h-3 w-3 text-amber-300/80" />
                    {healthIssue}
                  </span>
                  <span className="chip" title="Chat messages + saved eco actions in memory">
                    <Brain className="h-3 w-3 text-teal-300/80" />
                    {historyCount} msgs · {actionsCount} actions
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 xl:justify-end">
                  <span className="hidden items-center gap-1.5 pl-1 font-mono text-[9.5px] uppercase tracking-[0.18em] text-muted-foreground/50 sm:inline-flex">
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        syncing
                          ? "animate-pulse bg-amber-300"
                          : "bg-emerald-400 shadow-[0_0_8px_2px_rgba(52,211,153,0.55)]"
                      )}
                    />
                    {syncing ? "Syncing live tools" : "Live tools ready"}
                  </span>
                  <button
                    type="button"
                    onClick={refreshAll}
                    className="sheen inline-flex items-center gap-1.5 rounded-full border border-emerald-300/30 bg-gradient-to-b from-emerald-400/20 to-teal-500/10 px-3.5 py-1.5 text-[11px] font-semibold text-emerald-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_10px_24px_-14px_rgba(16,185,129,0.85)] transition-all duration-200 hover:border-emerald-300/55 hover:from-emerald-400/30"
                  >
                    <RefreshCw
                      className={cn("h-3 w-3 text-emerald-300", syncing && "animate-spin")}
                    />
                    {syncing ? "Syncing…" : "Refresh live"}
                  </button>
                </div>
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

            <footer className="flex flex-col items-center justify-between gap-2.5 border-t border-white/[0.06] pt-6 text-center text-[11px] leading-relaxed text-muted-foreground/60 sm:flex-row sm:text-left">
              <p className="inline-flex items-center gap-1.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-lg border border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-300/80">
                  <ShieldCheck className="h-3 w-3" />
                </span>
                EcoPilot · ReAct agent with live tools, long-term memory &amp; hard safety
                guardrails.
              </p>
              <p className="font-mono text-[10px] tracking-wide text-muted-foreground/50">
                Next.js 14 · NVIDIA NIM · Open-Meteo · Demo — not a medical device.
              </p>
            </footer>
          </div>
        </main>
      </div>

      {/* Mobile drawer: profile, state viewer, API status, tokens, actions, clear memory */}
      <Dialog open={drawerOpen} onOpenChange={setDrawerOpen}>
        <DialogContent
          hideClose
          aria-describedby={undefined}
          className="scroll-thin left-0 top-0 h-[100dvh] w-[90vw] max-w-[365px] translate-x-0 translate-y-0 gap-0 overflow-y-auto rounded-none rounded-r-3xl border-y-0 border-l-0 border-r border-emerald-500/20 bg-[linear-gradient(180deg,#061811_0%,#030f0a_100%)] p-4 pt-5 shadow-[24px_0_80px_-20px_rgba(0,0,0,0.95)] data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left"
        >
          <DialogTitle className="sr-only">EcoPilot profile, memory and settings</DialogTitle>
          <SidebarContent onClose={() => setDrawerOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
