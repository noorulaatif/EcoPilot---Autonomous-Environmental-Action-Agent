"use client";

import { useId, useState, type ReactNode } from "react";
import {
  Activity,
  BellRing,
  Braces,
  CheckCircle2,
  Circle,
  CloudSun,
  Cpu,
  Coins,
  Database,
  Leaf,
  ListChecks,
  Phone,
  RefreshCw,
  Trash2,
  UserRound,
  X,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatClock } from "@/lib/format";
import { useEcoStore } from "@/lib/store";
import { refreshApiStatus, syncLiveData } from "@/lib/sync";
import type { HealthIssue } from "@/lib/types";
import { cn } from "@/lib/utils";

const HEALTH_OPTIONS: HealthIssue[] = ["Asthma", "Allergy", "None"];

// ─────────────────────────────────────────────────────────────────────────────
// Small building blocks
// ─────────────────────────────────────────────────────────────────────────────

function SidebarSection({
  icon: Icon,
  title,
  action,
  children,
  className,
}: {
  icon: LucideIcon;
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "relative min-w-0 overflow-hidden rounded-[22px] border border-white/[0.065] bg-white/[0.022] p-3.5 shadow-tile transition-colors hover:border-emerald-400/20",
        className
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg border border-emerald-400/20 bg-emerald-400/[0.09] text-emerald-300">
            <Icon className="h-3.5 w-3.5" />
          </span>
          <h3 className="text-[11px] font-semibold tracking-[0.14em] text-emerald-100/85">{title}</h3>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function JsonToken({
  kind,
  children,
}: {
  kind: "key" | "string" | "number" | "null" | "punct" | "comment";
  children: ReactNode;
}) {
  const cls: Record<typeof kind, string> = {
    key: "text-emerald-300/90",
    string: "text-amber-200/90",
    number: "text-sky-300",
    null: "text-slate-400/80",
    punct: "text-muted-foreground/55",
    comment: "italic text-muted-foreground/40",
  };
  return <span className={cls[kind]}>{children}</span>;
}

function StateLine({
  name,
  value,
  comment,
  comma = true,
}: {
  name: string;
  value: ReactNode;
  comment?: string;
  comma?: boolean;
}) {
  return (
    <div className="whitespace-pre">
      <span className="inline-block w-3" />
      <JsonToken kind="key">{`"${name}"`}</JsonToken>
      <JsonToken kind="punct">: </JsonToken>
      {value}
      {comma && <JsonToken kind="punct">,</JsonToken>}
      {comment && <JsonToken kind="comment">{`  // ${comment}`}</JsonToken>}
    </div>
  );
}

function StatusPip({ state }: { state: "connected" | "offline" | "checking" }) {
  return (
    <span className="relative flex h-2 w-2 shrink-0">
      {state === "connected" && (
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
      )}
      <span
        className={cn(
          "relative inline-flex h-2 w-2 rounded-full",
          state === "connected" && "bg-emerald-400",
          state === "offline" && "bg-red-400",
          state === "checking" && "animate-pulse bg-amber-300"
        )}
      />
    </span>
  );
}

function ApiRow({
  label,
  detail,
  state,
  statusText,
  title,
}: {
  label: string;
  detail?: ReactNode;
  state: "connected" | "offline" | "checking";
  statusText: string;
  title?: string;
}) {
  return (
    <li className="flex items-start justify-between gap-2 py-2" title={title}>
      <div className="min-w-0">
        <div className="text-xs font-medium text-emerald-50/90">{label}</div>
        {detail && <div className="mt-0.5 text-[10px] leading-snug text-muted-foreground">{detail}</div>}
      </div>
      <span
        className={cn(
          "mt-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
          state === "connected" && "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
          state === "offline" && "border-red-500/25 bg-red-500/10 text-red-300",
          state === "checking" && "border-amber-500/25 bg-amber-500/10 text-amber-200"
        )}
      >
        <StatusPip state={state} />
        {statusText}
      </span>
    </li>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sections
// ─────────────────────────────────────────────────────────────────────────────

function BrandHeader({ onClose }: { onClose?: () => void }) {
  return (
    <header className="flex items-start justify-between gap-3 px-1 pt-1">
      <div className="flex items-center gap-3">
        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-200 via-emerald-400 to-teal-500 text-emerald-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_14px_32px_-10px_rgba(16,185,129,0.95)]">
          <Leaf className="h-5 w-5" strokeWidth={2.4} />
          <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#04100b] bg-lime-300 shadow-[0_0_8px_1px_rgba(163,230,53,0.8)]" />
        </div>
        <div className="min-w-0">
          <div className="font-display text-[22px] font-semibold leading-none tracking-tight text-emerald-50">
            Eco<span className="text-gradient-emerald">Pilot</span>
          </div>
          <p className="mt-1.5 text-[10.5px] leading-tight text-muted-foreground">
            Autonomous Environmental Action Agent
          </p>
        </div>
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sidebar"
          className="rounded-xl border border-white/10 bg-white/[0.03] p-1.5 text-muted-foreground transition-colors hover:bg-white/[0.07] hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </header>
  );
}

function ProfileSection() {
  const uid = useId();
  const name = useEcoStore((s) => s.name);
  const location = useEcoStore((s) => s.location);
  const healthIssue = useEcoStore((s) => s.health_issue);
  const emergencyContact = useEcoStore((s) => s.emergencyContact);
  const setProfile = useEcoStore((s) => s.setProfile);

  return (
    <SidebarSection icon={UserRound} title="User Profile">
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor={`${uid}-name`}>Name</Label>
          <Input
            id={`${uid}-name`}
            value={name}
            onChange={(e) => setProfile({ name: e.target.value.slice(0, 40) })}
            placeholder="e.g. Arun"
            autoComplete="given-name"
            maxLength={40}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`${uid}-city`}>City</Label>
          <Input
            id={`${uid}-city`}
            value={location}
            onChange={(e) => setProfile({ location: e.target.value.slice(0, 60) })}
            onBlur={(e) => {
              const cleaned = e.target.value.replace(/\s+/g, " ").trim();
              setProfile({ location: cleaned || "Tenkasi" });
            }}
            placeholder="e.g. Tenkasi"
            autoComplete="address-level2"
            maxLength={60}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`${uid}-health`}>
            Health Issue <span className="normal-case tracking-normal text-amber-200/70">· remembered forever</span>
          </Label>
          <Select
            value={healthIssue}
            onValueChange={(v) => setProfile({ health_issue: v as HealthIssue })}
          >
            <SelectTrigger id={`${uid}-health`} aria-label="Health issue">
              <SelectValue placeholder="Select health issue" />
            </SelectTrigger>
            <SelectContent>
              {HEALTH_OPTIONS.map((opt) => (
                <SelectItem key={opt} value={opt}>
                  {opt === "None" ? "None (no health condition)" : opt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`${uid}-contact`} className="flex items-center gap-1.5">
            <Phone className="h-3 w-3" /> Emergency Contact
          </Label>
          <Input
            id={`${uid}-contact`}
            value={emergencyContact}
            onChange={(e) => setProfile({ emergencyContact: e.target.value.slice(0, 80) })}
            placeholder="Phone or email (optional)"
            maxLength={80}
          />
          <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-muted-foreground/75">
            <BellRing className="mt-0.5 h-3 w-3 shrink-0 text-amber-300/70" />
            Only used if you approve an alert. Demo mode logs locally — it never actually calls or messages anyone.
          </p>
        </div>

        <p className="rounded-xl border border-emerald-400/15 bg-gradient-to-br from-emerald-500/[0.09] to-teal-500/[0.03] px-2.5 py-2 text-[10px] leading-relaxed text-emerald-100/70">
          Saved automatically in this browser. Your health issue is kept in long-term memory and applied to every answer.
        </p>
      </div>
    </SidebarSection>
  );
}

function StateViewerSection() {
  const location = useEcoStore((s) => s.location);
  const healthIssue = useEcoStore((s) => s.health_issue);
  const lastAQI = useEcoStore((s) => s.lastAQI);
  const lastWeather = useEcoStore((s) => s.lastWeather);
  const historyCount = useEcoStore((s) => s.history.length);
  const userActions = useEcoStore((s) => s.userActions);

  return (
    <SidebarSection
      icon={Braces}
      title="Live Agent State"
      action={
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-emerald-300">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
          Live
        </span>
      }
    >
      {/* Code-editor style window */}
      <div className="min-w-0 max-w-full overflow-hidden rounded-2xl border border-emerald-400/[0.12] bg-[#020a07] shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_16px_36px_-24px_rgba(0,0,0,0.95)]">
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.055] bg-white/[0.022] px-3 py-2">
          <div className="flex items-center gap-1.5" aria-hidden>
            <span className="h-2 w-2 rounded-full bg-rose-400/70" />
            <span className="h-2 w-2 rounded-full bg-amber-300/70" />
            <span className="h-2 w-2 rounded-full bg-emerald-400/70" />
          </div>
          <span className="truncate font-mono text-[9.5px] text-emerald-100/45">agent-state.json</span>
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-emerald-300/45">memory</span>
        </div>
        <div
          className="scroll-thin min-w-0 max-w-full overflow-x-auto px-3 py-3 font-mono text-[10px] leading-[1.85]"
          aria-label="Live agent state object"
        >
          <JsonToken kind="punct">{"{"}</JsonToken>
          <StateLine
            name="location"
            value={
              <JsonToken kind="string">{JSON.stringify(location || "Tenkasi")}</JsonToken>
            }
          />
          <StateLine
            name="health_issue"
            value={<JsonToken kind="string">{JSON.stringify(healthIssue)}</JsonToken>}
            comment="memory"
          />
          <StateLine
            name="lastAQI"
            value={
              lastAQI === null ? (
                <JsonToken kind="null">null</JsonToken>
              ) : (
                <JsonToken kind="number">{lastAQI}</JsonToken>
              )
            }
          />
          <StateLine
            name="lastWeather"
            value={
              lastWeather ? (
                <JsonToken kind="string">{JSON.stringify(lastWeather)}</JsonToken>
              ) : (
                <JsonToken kind="null">null</JsonToken>
              )
            }
          />
          <StateLine
            name="history"
            value={
              <span>
                <JsonToken kind="punct">[ </JsonToken>
                <JsonToken kind="number">{historyCount}</JsonToken>{" "}
                <JsonToken kind="punct">{historyCount === 1 ? "message" : "messages"}</JsonToken>
                <JsonToken kind="punct"> ]</JsonToken>
              </span>
            }
            comment="chat"
          />
          <StateLine
            name="userActions"
            value={
              <span>
                <JsonToken kind="punct">[ </JsonToken>
                <JsonToken kind="number">{userActions.length}</JsonToken>{" "}
                <JsonToken kind="punct">
                  {userActions.length === 1 ? "action" : "actions"}
                </JsonToken>
                <JsonToken kind="punct"> ]</JsonToken>
              </span>
            }
            comma={false}
          />
          <JsonToken kind="punct">{"}"}</JsonToken>
        </div>
      </div>
      <p className="mt-2 px-0.5 text-[10px] leading-relaxed text-muted-foreground/70">
        <span className="text-amber-200/70">health_issue</span> is long-term memory — applied to
        every answer. Tool observations, saves and safety decisions update this object live.
      </p>
    </SidebarSection>
  );
}

function ApiStatusSection() {
  const apiStatus = useEcoStore((s) => s.apiStatus);
  const loading = apiStatus.loading;
  const loaded = apiStatus.loaded;
  const nv = apiStatus.nvidia;

  const nvState: "connected" | "offline" | "checking" =
    loading && !loaded ? "checking" : nv.connected ? "connected" : "offline";

  return (
    <SidebarSection
      icon={Activity}
      title="API Status"
      action={
        <button
          type="button"
          onClick={() => void refreshApiStatus()}
          disabled={loading}
          aria-label="Refresh API status"
          title="Re-check API connectivity"
          className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[10px] font-medium text-emerald-100/80 transition-colors hover:border-emerald-400/35 hover:bg-emerald-900/30 hover:text-emerald-100 disabled:opacity-50"
        >
          <RefreshCw className={cn("h-3 w-3", loading && "animate-spin")} />
          {loading ? "Checking" : "Refresh"}
        </button>
      }
    >
      <ul className="divide-y divide-white/[0.05]">
        <ApiRow
          label="NVIDIA NIM"
          state={nvState}
          statusText={nvState === "checking" ? "Checking…" : nv.connected ? "Connected" : "Offline"}
          title={nv.message}
          detail={
            nv.connected ? (
              <span className="block">
                <span className="flex flex-wrap items-center gap-1.5">
                  <Cpu className="h-3 w-3 text-emerald-300/70" />
                  <span className="break-words font-mono text-[10px] text-emerald-100/80">
                    {nv.activeModel || nv.requestedModel}
                  </span>
                </span>
                {nv.fallback ? (
                  <span
                    className="mt-1 inline-flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-medium text-amber-200/90"
                    title={`Requested model "${nv.requestedModel}" is unavailable (NVIDIA retired it). EcoPilot automatically switched to the fallback model.`}
                  >
                    auto-fallback · {nv.requestedModel.split("/").pop()} unavailable
                  </span>
                ) : (
                  <span className="mt-0.5 block text-[10px] text-muted-foreground/70">
                    Requested model active
                  </span>
                )}
              </span>
            ) : nvState === "checking" ? (
              "Validating server-side API key…"
            ) : (
              <span className="block break-words">{nv.message || "Could not reach NVIDIA."}</span>
            )
          }
        />
        <ApiRow
          label="Open-Meteo Weather"
          state={loading && !loaded ? "checking" : apiStatus.openMeteo.connected ? "connected" : "offline"}
          statusText={
            loading && !loaded ? "Checking…" : apiStatus.openMeteo.connected ? "Connected" : "Offline"
          }
          detail={<span className="font-mono text-[10px]">get_live_weather()</span>}
        />
        <ApiRow
          label="Open-Meteo Air Quality"
          state={loading && !loaded ? "checking" : apiStatus.airQuality.connected ? "connected" : "offline"}
          statusText={
            loading && !loaded ? "Checking…" : apiStatus.airQuality.connected ? "Connected" : "Offline"
          }
          detail={<span className="font-mono text-[10px]">get_air_quality()</span>}
        />
      </ul>
      <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-white/[0.05] pt-2.5 text-[10px] text-muted-foreground/60">
        <span className="inline-flex items-center gap-1.5">
          <CloudSun className="h-3 w-3" /> Key stays server-side
        </span>
        <span>{apiStatus.checkedAt ? `Checked ${formatClock(apiStatus.checkedAt)}` : "Not checked yet"}</span>
      </div>
    </SidebarSection>
  );
}

function TokenUsageSection() {
  const usage = useEcoStore((s) => s.tokenUsage);
  const prompt = usage.prompt;
  const completion = usage.completion;
  const total = usage.total;
  const pct = total > 0 ? (prompt / total) * 100 : 0;

  return (
    <SidebarSection
      icon={Coins}
      title="Token Usage"
      action={
        <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
          {usage.requests} {usage.requests === 1 ? "call" : "calls"}
        </span>
      }
    >
      <div className="flex items-end justify-between gap-2">
        <div>
          <div className="font-display text-[26px] font-semibold leading-none tracking-tight text-emerald-50">
            {total.toLocaleString()}
          </div>
          <div className="mt-1.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/65">
            total tokens
          </div>
        </div>
        <div className="space-y-0.5 text-right text-[10px] leading-relaxed text-muted-foreground">
          <div>
            <span className="text-emerald-300">prompt</span> {prompt.toLocaleString()}
          </div>
          <div>
            <span className="text-teal-300">completion</span> {completion.toLocaleString()}
          </div>
        </div>
      </div>

      <div className="mt-3 flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className="h-full bg-gradient-to-r from-emerald-400 to-emerald-500 transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
        <div
          className="h-full bg-gradient-to-r from-teal-400 to-sky-400 transition-all duration-500"
          style={{ width: `${total > 0 ? 100 - pct : 0}%` }}
        />
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground/70">
        {usage.model ? (
          <>
            Last model: <span className="break-all font-mono text-emerald-200/80">{usage.model}</span>
          </>
        ) : (
          "Live in-chat LLM calls only — dashboard sync uses no tokens."
        )}
      </p>
    </SidebarSection>
  );
}

function ActionTrackerSection() {
  const userActions = useEcoStore((s) => s.userActions);
  const toggleActionStatus = useEcoStore((s) => s.toggleActionStatus);
  const removeUserAction = useEcoStore((s) => s.removeUserAction);

  const done = userActions.filter((a) => a.status === "Done").length;

  return (
    <SidebarSection
      icon={ListChecks}
      title="Action Tracker"
      action={
        <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
          {done}/{userActions.length} done
        </span>
      }
    >
      {userActions.length === 0 ? (
        <p className="rounded-xl border border-dashed border-emerald-900/50 bg-emerald-950/20 px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
          No eco actions yet. Ask for a tip, then tap{" "}
          <span className="font-medium text-emerald-200/90">Save for later</span> or{" "}
          <span className="font-medium text-emerald-200/90">I did it</span> on any answer.
        </p>
      ) : (
        <ul className="scroll-thin max-h-60 space-y-1.5 overflow-y-auto pr-1">
          {userActions.map((a) => {
            const isDone = a.status === "Done";
            return (
              <li
                key={a.id}
                className={cn(
                  "group flex items-start gap-2 rounded-xl border px-2.5 py-2 transition-colors",
                  isDone
                    ? "border-emerald-400/20 bg-emerald-500/[0.07]"
                    : "border-white/[0.06] bg-white/[0.02] hover:border-emerald-400/25"
                )}
              >
                <button
                  type="button"
                  onClick={() => toggleActionStatus(a.id)}
                  aria-label={isDone ? `Mark "${a.action}" as Pending` : `Mark "${a.action}" as Done`}
                  title={isDone ? "Mark as Pending" : "Mark as Done"}
                  className={cn(
                    "mt-0.5 shrink-0 rounded-full transition-colors",
                    isDone
                      ? "text-emerald-400 hover:text-emerald-300"
                      : "text-muted-foreground/60 hover:text-emerald-300"
                  )}
                >
                  {isDone ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
                </button>
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      "break-words text-[11.5px] leading-snug",
                      isDone ? "text-muted-foreground line-through" : "text-emerald-50/95"
                    )}
                  >
                    {a.action}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        "rounded-full border px-1.5 py-px text-[9px] font-semibold uppercase tracking-[0.12em]",
                        isDone
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                          : "border-amber-500/30 bg-amber-500/10 text-amber-200"
                      )}
                    >
                      {a.status}
                    </span>
                    {a.createdAt && (
                      <span className="text-[9px] text-muted-foreground/55">
                        {formatClock(a.createdAt)}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeUserAction(a.id)}
                  aria-label={`Remove "${a.action}"`}
                  title="Remove action"
                  className="mt-0.5 shrink-0 rounded-lg p-1 text-muted-foreground/40 opacity-70 transition-colors hover:bg-red-950/40 hover:text-red-300 group-hover:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </SidebarSection>
  );
}

function ClearMemoryControl() {
  const clearMemory = useEcoStore((s) => s.clearMemory);
  const [open, setOpen] = useState(false);

  const confirm = () => {
    clearMemory();
    setOpen(false);
    toast.success("Memory cleared", {
      description: "Reset to default state — Tenkasi · Asthma · cached 142 AQI / 32°C.",
    });
    // Refresh live dashboard data for the restored default city.
    void syncLiveData();
  };

  return (
    <div className="space-y-2 px-0.5">
      <Button
        type="button"
        variant="destructive-outline"
        className="w-full"
        onClick={() => setOpen(true)}
      >
        <Trash2 className="h-4 w-4" />
        Clear Memory
      </Button>
      <p className="text-center text-[10px] leading-relaxed text-muted-foreground/60">
        Resets state to the default snapshot, clears chat history, saved actions and token counters on this device.
      </p>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/10 text-red-300 shadow-[0_12px_30px_-16px_rgba(239,68,68,0.8)]">
              <Trash2 className="h-5 w-5" />
            </div>
            <DialogTitle>Clear all EcoPilot memory?</DialogTitle>
            <DialogDescription>
              This wipes your profile (name, emergency contact), health memory, chat history, saved
              eco actions, alert log and token counters stored in this browser. The core state resets to{" "}
              <span className="font-medium text-emerald-200">
                Tenkasi · Asthma · 142 AQI · 32°C
              </span>
              . This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={confirm}>
              <Trash2 className="h-4 w-4" />
              Yes, clear memory
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Exports
// ─────────────────────────────────────────────────────────────────────────────

/** Scrollable sidebar body — used by the desktop aside and the mobile drawer. */
export function SidebarContent({ onClose }: { onClose?: () => void }) {
  return (
    <div className="flex min-w-0 max-w-full flex-col gap-3.5">
      <BrandHeader onClose={onClose} />
      <ProfileSection />
      <StateViewerSection />
      <ApiStatusSection />
      <TokenUsageSection />
      <ActionTrackerSection />
      <ClearMemoryControl />
      <p className="flex items-center justify-center gap-1.5 pb-1 text-center text-[10px] text-muted-foreground/50">
        <Database className="h-3 w-3" />
        Memory lives in your browser (localStorage) · NVIDIA key stays server-side
      </p>
    </div>
  );
}

/** Desktop sidebar (lg and up): sticky, full viewport height, independently scrollable. */
export function Sidebar() {
  return (
    <aside className="scroll-thin sticky top-0 hidden h-screen w-[330px] shrink-0 overflow-y-auto border-r border-white/[0.06] bg-[#030f0a]/85 px-3.5 py-5 shadow-[inset_-1px_0_0_rgba(255,255,255,0.025)] lg:block xl:w-[348px]">
      <SidebarContent />
    </aside>
  );
}
