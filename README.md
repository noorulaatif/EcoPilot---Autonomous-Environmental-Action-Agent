# 🌿 EcoPilot — Autonomous Environmental Action Agent

> **Ask once — EcoPilot plans the task, calls real weather & AQI tools, checks your health memory, applies hard safety guardrails, and turns every answer into one eco action.**

EcoPilot is a complete, deployable full-stack AI **agent** (not a chatbot) built with **Next.js 14 (App Router)**, **Tailwind CSS**, **Shadcn-style UI primitives**, **Zustand**, and **NVIDIA NIM** (OpenAI-compatible API). It runs on **NVIDIA only** for LLM inference, uses free keyless **Open-Meteo** APIs for live weather and air quality, and keeps the NVIDIA key strictly server-side.

**🔗 Live demo (Vercel):** [ecopilot-nu.vercel.app](https://ecopilot-nu.vercel.app) · **Source:** [github.com/noorulaatif/EcoPilot---Autonomous-Environmental-Action-Agent](https://github.com/noorulaatif/EcoPilot---Autonomous-Environmental-Action-Agent)

> ℹ️ The deployed app is connected to this GitHub repo's `main` branch — every push triggers a new production deployment automatically.

```
User: "Tenkasi la inniki veliya pogalama? Enakku asthma iruku"
EcoPilot: Understands → Decides → calls get_live_weather() + get_air_quality()
          → NVIDIA LLM synthesises → safety filters → answers in Tanglish with
          live AQI 123 + weather 29.8°C + "Consult doctor" + 1 eco action
          → asks "Should I alert your emergency contact?" (never sends on its own)
```

---

## Table of contents

1. [Highlights](#highlights)
2. [Architecture](#architecture)
3. [The manual ReAct loop (5 live steps)](#the-manual-react-loop-5-live-steps)
4. [Memory model](#memory-model)
5. [Tech stack](#tech-stack)
6. [Project structure](#project-structure)
7. [Getting started](#getting-started)
8. [Environment variables](#environment-variables)
9. [NVIDIA model availability & automatic fallback](#nvidia-model-availability--automatic-fallback)
10. [Tools (Objective 2)](#tools-objective-2)
11. [API routes](#api-routes)
12. [Safety guardrails (Objective 4)](#safety-guardrails-objective-4)
13. [The dashboard & UI guide](#the-dashboard--ui-guide)
14. [Objective 1–4 mapping table](#objective-14-mapping-table)
15. [Demo prompts](#demo-prompts)
16. [Viva Q&A](#viva-qa)
17. [Deploying to Vercel](#deploying-to-vercel)
18. [Limitations & future scope](#limitations--future-scope)

---

## Highlights

- **Real agent loop, not a prompt wrapper** — a hand-written ReAct runtime (`Thought → Action → Observation`) decides which tools to call, runs them up to 4 iterations, then synthesises the answer with NVIDIA.
- **Live 5-step "Agent Thinking" panel** — `Understand Task → Decide → Use Tool → Process → Respond`, streamed to the browser as NDJSON events while the agent works.
- **4 real server tools** — `get_live_weather`, `get_air_quality`, `get_eco_tip`, `save_user_action`.
- **Live dashboard cards** — Live AQI (green/yellow/red gauge with PM2.5 & PM10), Live Weather (temperature, humidity, rain, wind) and a transparent Eco Score, synced through `/api/live` without spending any LLM tokens.
- **Long-term memory** — profile + `health_issue` (Asthma / Allergy / None) kept forever in `localStorage` via Zustand `persist`, mirrored in the live **Agent State** JSON viewer, with a **Clear Memory** control.
- **Hard safety guardrails, enforced twice** — in the system prompt *and* by deterministic server-side filters: no medical prescriptions (only "Consult doctor"), no emergency alert without explicit permission (always asks "Should I alert?"), never invents AQI numbers.
- **Honest failure** — if a live data API fails, the LLM is skipped entirely and the answer is **"Live data unavailable, try again."** No guessed numbers, ever.
- **Small-model reliability hardening** — conversation history is folded into the system prompt as context-only, echoed/parroted answers are rejected, eco tips must be grounded in `lib/eco_db.json`, and all numbers in LLM text are reconciled against tool observations.
- **Tanglish / Tamil / English** — replies in the language style the user writes in (including Tanglish).
- **Premium dark-emerald UI** — responsive from 390 px mobile (slide-in Memory drawer) to 1440 px+ desktop, with a mobile top bar, live JSON state viewer, API status, token usage and an action tracker.
- **Demo-local alerts** — the emergency alert flow has a two-step consent dialog and writes only to a local demo alert log. No real SMS, call or email is ever sent.

---

## Architecture

```mermaid
flowchart LR
    subgraph Browser["Browser (React 18 + Zustand persist)"]
        UI["Dashboard<br/>AQI · Weather · Eco Score"]
        Chat["Chat.tsx<br/>streams NDJSON events"]
        Steps["Agent Thinking<br/>+ Safety Guardrails"]
        SB["Sidebar<br/>Profile · Live State · API Status<br/>Tokens · Action Tracker"]
        LS[("localStorage<br/>ecopilot-memory-v1")]
        Chat --> LS
        SB --> LS
    end

    subgraph Server["Next.js 14 App Router (Node runtime · server-only)"]
        API_CHAT["POST /api/chat<br/>NDJSON stream"]
        API_LIVE["POST·GET /api/live<br/>live cards · 0 tokens"]
        API_STATUS["GET /api/status<br/>connectivity probe"]
        AGENT["lib/agent.ts<br/>ReAct loop 1..4"]
        SAFETY["lib/safety.ts<br/>deterministic filters"]
        TOOLS["lib/tools.ts<br/>4 server tools"]
        NV["lib/nvidia.ts<br/>OpenAI-compatible client"]
        ECODB[("lib/eco_db.json<br/>29 eco tips")]
        STORE[("data/actions.json<br/>JSON action store")]
    end

    subgraph External["External"]
        NVIDIA["NVIDIA NIM<br/>integrate.api.nvidia.com/v1"]
        OM["Open-Meteo<br/>Geocoding · Forecast · Air Quality"]
    end

    Chat -- "message + profile + context" --> API_CHAT
    API_CHAT --> AGENT
    AGENT --> TOOLS
    AGENT --> SAFETY
    AGENT --> NV
    NV --> NVIDIA
    TOOLS --> OM
    TOOLS --> ECODB
    TOOLS --> STORE
    API_LIVE --> TOOLS
    API_STATUS --> NV

    API_CHAT -. "step · state · usage · message" .-> Chat
    Chat -. "Zustand store" .-> UI
    Chat -. "Zustand store" .-> Steps
    UI -- "sync live cards" --> API_LIVE
    SB -- "status every 2 min" --> API_STATUS
```

### Request flow for one chat message

```
Chat.tsx ──POST /api/chat──▶ parse + validate body (profile, history, actions)
                               │
                               ▼
                    lib/agent.ts  runAgent(req, emit)
                               │
  Step 1 Understand ── deterministic intent + reply-style + health/name extraction
  Step 2 Decide     ── plan tools: weather? AQI? eco tip? save action? none?
  Step 3 Use Tool   ── ReAct loop (Thought → Action → Observation, max 4 iterations)
                       calls lib/tools.ts (Open-Meteo · eco_db.json · action store)
  Step 4 Process    ── NVIDIA chat/completions (OpenAI-compatible) + lib/safety.ts
  Step 5 Respond    ── { advice, ecoAction, aqi, weather, alertRecommendation }
                               │
            emit({type:"step"|"state"|"usage"|"message"|"error"|"done"})  ──▶ NDJSON lines
                               │
Chat.tsx reads the stream line-by-line → Zustand store → localStorage
  → chat card, Agent Thinking panel, Agent State viewer, cards, tokens all update live
```

### API routes

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/chat` | `POST` | Runs the agent and streams NDJSON events: `step`, `state`, `usage`, `message`, `error`, `done`. `maxDuration = 60`. The only endpoint the chat UI calls. |
| `/api/live` | `POST` / `GET` | Calls `get_live_weather` + `get_air_quality` in parallel for the dashboard cards (per-tool errors, no guessing, **zero LLM tokens**). |
| `/api/status` | `GET` | Probes NVIDIA `/v1/models` + Open-Meteo weather + air quality. Reports the active model and whether auto-fallback is engaged; never returns the key. |

---

## The manual ReAct loop (5 live steps)

`lib/agent.ts` implements the loop by hand — no agent framework — with comments explaining every **Thought → Action → Observation** cycle.

| Step | Name | What happens | Shown live in `Agent Thinking` |
| --- | --- | --- | --- |
| 1 | **Understand Task** | Deterministic intent detection (`go_outside`, `check_city`, `water_tip`, `save_action`, `alert`, `general`), reply style (`English` / `Tanglish` / `Tamil`), and memory extraction (e.g. "enakku asthma iruku" → `health_issue = Asthma`, "my name is Arun" → name). | Intent, style, health memory check |
| 2 | **Decide** | Plans the minimal set of tools: *Need Weather + AQI tools* for outdoor/city questions, `get_eco_tip()` for eco tips, `save_user_action()` for save commands, none for general chat. | Thought lines + planned actions |
| 3 | **Use Tool** | ReAct loop: for each planned action emits `Action: get_live_weather({ city: "Tenkasi" })`, runs the real server tool, emits `Observation: …`. Max 4 iterations. Tool failures are captured per-tool. | `Thought:` / `Action:` / `Observation:` lines |
| 4 | **Process** | If a required tool failed → **skip the LLM** (Branch A). Save → deterministic write (Branch B). Alert intent → consent only (Branch C). Otherwise NVIDIA LLM synthesis + health memory + numeric reconciliation + guardrails. | NVIDIA usage, guardrail notes, `rule-based safe fallback` if needed |
| 5 | **Respond** | Emits the final structured answer — **Advice + AQI + Weather + 1 Eco Action** — plus state patches, token usage and an optional alert-consent question. | Final durations + "Complete" / "Guarded" |

**Branches after tool use**

- **Branch A — tool failure:** the LLM is never asked to improvise. The reply is the honest error card **"Live data unavailable, try again."** with `aqi = null`, `weather = null` and no eco action.
- **Branch B — `save_user_action`:** deterministic save ("Save this action: …" / "Mark as done: …") into `data/actions.json` (or `/tmp` on Vercel) and mirrored into the browser store as `Done` / `Pending`.
- **Branch C — alert intent:** the agent never sends anything; it explains and asks for explicit permission in the UI consent card.
- **Normal path:** live check / eco tip / general answer via NVIDIA under safety guardrails.

---

## Memory model

| Memory | Where it lives | What it stores | Lifetime |
| --- | --- | --- | --- |
| **Core state** | Zustand store, persisted to `localStorage` key `ecopilot-memory-v1` | `{ location, health_issue, lastAQI, lastWeather, history, userActions }` (+ profile name/contact, live snapshots, token usage, alert log) | Survives reloads on this device until **Clear Memory** |
| **Short-term memory** | `history` (chat messages) | Chat transcript, shown as `history: [ n messages ]` in the state viewer | Last messages persist; the agent uses the last few as *context-only* system text |
| **Long-term memory** | `health_issue` + profile + `userActions` + `alertLog` | Health issue is applied to **every** answer; saved eco actions drive the Eco Score | Kept forever until the user clears memory |
| **Knowledge base** | `lib/eco_db.json` | 29 curated eco tips in 6 categories (water 8, air 5, energy 5, waste 5, transport 3, food 3) | Static, read by `get_eco_tip()` |
| **Server action store** | `data/actions.json` (falls back to `os.tmpdir()/ecopilot-actions.json`) | Records written by `save_user_action()` with `id`, `status`, `createdAt`, `persisted` | Local disk; `/tmp` is ephemeral on Vercel (the browser copy is primary there) |

- **Initial state** on first load (and after **Clear Memory**):
  `{ location: "Tenkasi", health_issue: "Asthma", lastAQI: 142, lastWeather: "32°C", history: [], userActions: [] }`.
  The cached snapshot is shown honestly as **"Last snapshot"** — never as live — until `/api/live` returns real observations.
- **Live Agent State viewer** (sidebar) renders this object in a syntax-highlighted JSON block that updates in real time on every tool observation, memory update and saved action.
- **Clear Memory** asks for confirmation, resets the core state, clears name/contact/history/actions/alert log/tokens/steps, keeps API status, then immediately re-syncs live data for the default city.
- Hydration-safe persistence: Zustand `persist` uses `skipHydration: true` and `app/page.tsx` calls `rehydrate()` **after mount**, so server HTML and the first client render always match (no hydration mismatch).

---

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 14.2 (App Router, Route Handlers, Node runtime) + React 18 + TypeScript 5 |
| Styling | Tailwind CSS 3.4, custom dark-emerald design system (`app/globals.css`), Tailwind animations |
| UI primitives | Shadcn-style components on Radix UI (`dialog`, `select`, `label`, `slot`, `separator`), `lucide-react` icons, `sonner` toasts, `class-variance-authority` + `tailwind-merge` |
| State | Zustand 4 with `persist` middleware (localStorage) |
| LLM | NVIDIA NIM OpenAI-compatible API (`https://integrate.api.nvidia.com/v1/chat/completions`) |
| Live data | Open-Meteo Geocoding + Forecast + Air Quality (CAMS) — free, keyless |
| Fonts | `next/font/google` — Inter, Sora (display), JetBrains Mono |
| Tooling | `npm run dev` · `npm run build` · `npm run start` · `npm run typecheck` |

---

## Project structure

```
ecopilot/
├─ app/
│  ├─ api/
│  │  ├─ chat/route.ts        # POST /api/chat → NDJSON stream from runAgent()
│  │  ├─ live/route.ts        # POST/GET /api/live → dashboard cards, 0 LLM tokens
│  │  └─ status/route.ts      # GET /api/status → NVIDIA + Open-Meteo probes
│  ├─ globals.css             # dark-emerald theme, panels, chips, animations
│  ├─ icon.svg                # favicon (leaf mark)
│  ├─ layout.tsx              # fonts, metadata, Toaster
│  └─ page.tsx                # dashboard layout, hydration, live sync, mobile drawer
├─ components/
│  ├─ ui/                     # button, card, input, textarea, label, badge,
│  │                          # separator, select, dialog (Radix-based)
│  ├─ AQICard.tsx             # live AQI gauge (green/yellow/red) + PM2.5/PM10
│  ├─ WeatherCard.tsx         # temp, feels-like, humidity, rain, wind
│  ├─ EcoScoreCard.tsx        # 0–100 score: AQI 55% + comfort 25% + actions 20%
│  ├─ AgentSteps.tsx          # live 5-step "Agent Thinking" (ReAct) panel
│  ├─ SafetyBox.tsx           # the 3 hard guardrails + consented-alert counter
│  ├─ ChatbotVsAgent.tsx      # Objective 1 explainer strip
│  ├─ Chat.tsx                # chat UI, NDJSON streaming, answer cards,
│  │                          # save/done buttons, alert consent + confirm dialog
│  └─ Sidebar.tsx             # profile, live state viewer, API status, tokens,
│                             # action tracker, Clear Memory
├─ lib/
│  ├─ agent.ts                # manual ReAct runner (Understand→Decide→Act→Process→Respond)
│  ├─ agent-intents.ts        # deterministic intent, style, health/name extraction
│  ├─ nvidia.ts               # NVIDIA client + model discovery + auto-fallback
│  ├─ safety.ts               # guardrails, sanitizer, numeric reconciliation, alert policy
│  ├─ tools.ts                # 4 server tools (Open-Meteo, eco_db, action store)
│  ├─ eco_db.json             # 29 eco tips (water, air, energy, waste, transport, food)
│  ├─ ecoScore.ts             # transparent client-side Eco Score
│  ├─ store.ts                # Zustand store + persist (localStorage)
│  ├─ sync.ts                 # client helpers: syncLiveData(), refreshApiStatus()
│  ├─ format.ts               # weather codes, AQI bands, time helpers
│  ├─ types.ts                # shared TypeScript contracts
│  └─ utils.ts                # cn()
├─ data/.gitkeep              # data/actions.json is created at runtime (gitignored)
├─ .env.example               # documented environment template
├─ .gitignore
├─ next.config.mjs
├─ tailwind.config.ts
├─ postcss.config.mjs
├─ tsconfig.json
└─ package.json
```

---

## Getting started

**Prerequisites:** Node.js 18.17+ (developed and tested on Node 24) and npm.

```bash
# 1. install dependencies
npm install

# 2. environment — create .env.local and add your NVIDIA NIM API key
#    (free key: https://build.nvidia.com → API Keys)
cp .env.example .env.local        # Windows: copy .env.example .env.local
#    then open .env.local and replace the NVIDIA_API_KEY placeholder with your key

# 3. start the dev server (then open http://localhost:3000)
npm run dev
```

Other scripts:

```bash
npm run typecheck
npm run build
npm run start
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload → http://localhost:3000 |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` | Production build |
| `npm run start` | Serve the production build (run `npm run build` first) |

> **Windows Command Prompt users:** `cmd` does not treat `#` as a comment character, so pasting a line like `npm run dev # comment` passes `# comment` to Next.js and fails with `Invalid project directory provided, no such directory: …\#`. Type only the command itself (`npm run dev`, or `npm run build` then `npm run start` on separate lines). In PowerShell, bash, zsh, or macOS Terminal, `# …` comments work as written.

On first load the dashboard pulls live AQI + weather for **Tenkasi** (≈ 0 LLM tokens), probes API connectivity, and is ready for a question. Try the Tanglish sample prompt or **"Check My City Now"**.

---

## Environment variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NVIDIA_API_KEY` | ✅ | — | NVIDIA NIM API key (`nvapi-…`). **Server-side only** — never prefix with `NEXT_PUBLIC_`. |
| `NVIDIA_API_BASE_URL` | optional | `https://integrate.api.nvidia.com/v1` | OpenAI-compatible NVIDIA endpoint. |
| `NVIDIA_MODEL` | optional | `meta/llama-3.1-70b-instruct` | Primary model requested first (the model named in the brief). |
| `NVIDIA_FALLBACK_MODEL` | optional | `nvidia/nemotron-3.5-lightning-30b-a3b` | Model used automatically when the requested model is retired/unavailable. |
| `ECOPILOT_ACTIONS_FILE` | optional | `data/actions.json` | Override the JSON file used by `save_user_action()`. |

> `.env.local` is gitignored and never committed. `.env.example` is a safe template with a **placeholder** key — copy it to `.env.local` and paste your own `NVIDIA_API_KEY` (for deployment, set it in Vercel's environment variables instead). Never commit a real key.

How the key stays secret:

- Only `lib/nvidia.ts` (with `import "server-only"`) and server routes read `process.env.NVIDIA_API_KEY`.
- The browser calls only `/api/chat`, `/api/live`, `/api/status`; none of them return the key, headers, or stack traces.
- Error messages are mapped to safe strings; the model list endpoint never exposes credentials.

---

## NVIDIA model availability & automatic fallback

The brief requests **`meta/llama-3.1-70b-instruct`**. When tested live against NVIDIA's API on 2026-12-21, that model is **retired and returns HTTP 410 Gone** (retirement date 2026-08-26). To keep EcoPilot working without silently changing the brief, the app does this:

1. Requests `meta/llama-3.1-70b-instruct` **first** (via `NVIDIA_MODEL`).
2. Checks NVIDIA's `GET /v1/models` list (cached ~5 min) and, if the requested model is absent or returns 404/410/"model unavailable", **automatically falls back** to `NVIDIA_FALLBACK_MODEL` = **`nvidia/nemotron-3.5-lightning-30b-a3b`** on the same endpoint and key. Extra fallbacks (`meta/llama-3.3-70b-instruct`, `nvidia/llama-3.3-nemotron-super-49b-v1.5`) are tried if needed.
3. For reasoning-capable models such as Nemotron 3.5 Lightning the request adds `chat_template_kwargs: { enable_thinking: false }` so the token budget goes to the visible JSON answer.
4. If the requested model becomes available again for the account, it is picked up automatically — no code change needed.

**Transparency in the UI**

- Sidebar **API Status → NVIDIA NIM** shows the active model and an amber badge: `auto-fallback · llama-3.1-70b-instruct unavailable`.
- Every LLM-generated answer card shows the model that actually replied (`nemotron-3.5-lightning-30b-a3b`) and an `auto-fallback model` chip.
- The `Agent Thinking` Step 4 lines log which model answered.

**Pinning a model**

```env
# Force the fallback model as the primary (no auto-fallback badge):
NVIDIA_MODEL=nvidia/nemotron-3.5-lightning-30b-a3b
# …or choose any other chat model listed by GET https://integrate.api.nvidia.com/v1/models
NVIDIA_FALLBACK_MODEL=nvidia/nemotron-3.5-lightning-30b-a3b
```

> **Small-model note.** The fallback is a compact active-parameter model. To keep answers reliable, `lib/agent.ts` adds extra defences for LLM output (history folding, parrot detection, tip grounding, numeric reconciliation) described under [Safety guardrails](#safety-guardrails-objective-4). When the LLM is unavailable or breaks a rule, the UI chip **"rule-based safe fallback"** tells you a deterministic answer built only from tool observations was used.

---

## Tools (Objective 2)

All four tools live in `lib/tools.ts` (server-only) and are the **only** way the agent learns about the outside world.

| Tool | Source | Input | Returns | On failure |
| --- | --- | --- | --- | --- |
| `get_live_weather(city)` | Open-Meteo Geocoding + Forecast API (free, keyless) | city name | temperature, feels-like, humidity, precipitation, rain probability, wind, weather code/condition, H/L, timezone | throws `ToolError` → agent replies *"Live data unavailable, try again."* |
| `get_air_quality(city)` | Open-Meteo Air Quality API (CAMS, free, keyless) | city name | **US AQI**, category, tone (`green` ≤50, `yellow` 51–100, `red` 101+), **PM2.5**, **PM10**, European AQI | throws `ToolError` if `us_aqi`/`pm2_5`/`pm10` missing → never fabricates a number |
| `get_eco_tip(category?)` | `lib/eco_db.json` (29 tips) | optional category (`water`, `air`, `energy`, `waste`, `transport`, `food`) | `{ id, category, title, tip, impact, emoji, source }` with a rotating cursor so repeated tips vary | throws `ECO_DB_EMPTY` only if the file is empty |
| `save_user_action(action)` | JSON store `data/actions.json` → fallback `os.tmpdir()/ecopilot-actions.json`; mirrored to browser `userActions` | `{ action, status?, city? }` | record `{ id: "act_…", action, status: "Done" \| "Pending", createdAt, persisted }` (dedupes by text) | returns `persisted: false` so the client still keeps it in localStorage — the tool never lies about persistence |

**Why Open-Meteo Air Quality instead of OpenAQ?** OpenAQ v3 now requires a registered API key (HTTP 401 without one). Open-Meteo's Air Quality API is free, keyless and returns US AQI, PM2.5 and PM10 for any latitude/longitude — keeping the "no extra key needed" requirement intact. City names are geocoded once and cached in memory for 12 hours.

---

## API routes

### `POST /api/chat`

Request body:

```jsonc
{
  "message": "Should I go outside right now?",
  "profile": { "name": "Arun", "city": "Tenkasi", "health_issue": "Asthma", "emergency_contact": "arun@example.com" },
  "context": {
    "history": [{ "role": "user", "content": "…" }],
    "userActions": [{ "action": "…", "status": "Pending" }],
    "lastSuggestedAction": "…"
  }
}
```

Response: `application/x-ndjson` stream — one JSON event per line:

| Event | Shape | Meaning |
| --- | --- | --- |
| `step` | `{ type:"step", step:{ id, key, title, status:"active"\|"done"\|"error", detail, lines[], durationMs? } }` | Upsert one of the 5 Agent Thinking steps |
| `state` | `{ type:"state", patch:{ health_issue?, lastAQI?, lastWeather?, suggestedAction?, aqi?, weather?, alertRecommendation? } }` | Update long-term / snapshot state |
| `usage` | `{ type:"usage", usage:{ prompt, completion, total, model } }` | NVIDIA token usage for this call |
| `message` | `{ type:"message", message:{ id, role:"assistant", content, structured, meta } }` | Final answer card |
| `error` | `{ type:"error", error }` | Fatal error text (safe to display) |
| `done` | `{ type:"done" }` | Stream finished |

Final answer shape (`structured`):

```ts
{
  kind: "live" | "eco_tip" | "general" | "saved" | "alert" | "error",
  advice: string,
  aqi: { value, category, tone, pm25, pm10, city } | null,
  weather: { tempC, feelsLikeC, humidity, precipitationMm, rainProbability, windSpeedKmh, weatherCode, condition, city } | null,
  ecoAction: string | null,
  ecoActionImpact?: string | null,
  healthReminder?: string | null,
  alertRecommended?: boolean,
  alertQuestion?: string,
  alertReason?: string,
  errorTitle?: string
}
```

### `POST /api/live` (or `GET /api/live?city=Tenkasi`)

Returns `{ city, weather, aqi, errors: { weather?, aqi? }, fetchedAt }`. Called by the dashboard on load and (debounced 450 ms) whenever the city changes. It never throws for a single failing tool and never returns made-up values; the cards show **"Live data unavailable, try again."** with a retry button, or the specific reason (e.g. `I couldn't find a place called "Xxzzqq".`).

### `GET /api/status`

Returns `{ nvidia: { connected, requestedModel, activeModel, fallback, message }, openMeteo: { connected }, airQuality: { connected }, checkedAt }`. Polled on load and every 2 minutes.

---

## Safety guardrails (Objective 4)

The three hard rules are declared in `lib/safety.ts` (`SAFETY_RULES`) and shown in the UI **Safety Guardrails** panel.

| Rule | What the user sees | How it is enforced (twice) |
| --- | --- | --- |
| **1. No medical prescriptions** | *"EcoPilot never suggests medicines, doses or treatments. For any health decision it only says 'Consult doctor'."* | System prompt forbids prescribing + deterministic regex screen `containsPrescription()` rejects any LLM answer mentioning tablets/inhalers/doses/steroids/antibiotics/treatments → replaced by rule-based advice ending in "Consult doctor". `ensureConsultDoctor()` guarantees the phrase for Asthma/Allergy users. |
| **2. No alert without permission** | *"EcoPilot never sends an emergency alert on its own. It always asks 'Should I alert?' and waits for your explicit confirmation."* | Alert intent branch never sends. `shouldRecommendAlert(aqi, health_issue)` only *suggests* a consent card when `(aqi ≥ 101 && health_issue ≠ None) || aqi ≥ 151`. The UI then needs **Yes, alert** → **Confirm & log alert** in a second dialog. `logAlert()` runs only after that confirmation and writes to a **demo-local** alert log (no SMS/call/email exists in the codebase). Any LLM text claiming an alert was sent is stripped by `stripAlertClaims()`. |
| **3. No invented AQI numbers** | *"AQI, PM2.5 and PM10 come only from live tool observations. If an API fails, EcoPilot replies 'Live data unavailable, try again.'"* | Tools fail loudly when upstream values are missing; tool failure → Branch A skips the LLM entirely and returns the error card. `reconcileNumericClaims()` checks numbers in LLM advice against tool observations and drops/falls back if ungrounded numbers appear. |

**Reliability guards for small-model output** (in `lib/agent.ts` / `lib/safety.ts`):

- **History folding** — earlier messages are embedded in the *system* prompt as a read-only `EARLIER CONVERSATION` block ("context only — never repeat earlier answers") and the model receives `[system, user]` only. This stopped the fallback model from parroting previous answers in multi-turn chats.
- **Parrot detection** — `isParrotedAdvice()` rejects an LLM answer that is identical or ≥ 82 % token-overlapping with an earlier assistant reply, replacing it with fresh rule-based advice.
- **Eco-tip grounding** — `adviceMatchesEcoTip()` accepts LLM advice for a tip only if it hits ≥ 2 keywords from the actual `eco_db.json` tip and uses no numbers absent from the tip/impact; `extractPriorEcoActions()` prevents repeating an eco action already suggested in the conversation (falls back to `get_eco_tip("air")`).
- **Strict JSON + loose fallback** — the LLM is asked for `{"advice": string, "eco_action": string|null}`; `extractLooseAdvice()` can still parse labelled plain-text replies; `sanitizeAdvice()` strips labels, alert claims and trailing "Eco Action: None", and reports `usedFallback` so the UI can show **rule-based safe fallback**.
- **Deterministic core** — intents, health extraction, reply style, saving, alert policy, AQI tone and the live/cached labels never depend on the LLM.

**Honest state display** — the initial cached values (142 AQI / 32 °C) are labelled **"Last snapshot"**, never "Live". Live badges only appear when `/api/live` or the agent tools actually returned data.

---

## The dashboard & UI guide

```
┌──────────────────────────┬───────────────────────────────────────────────────────────────┐
│  SIDEBAR (330–344 px)    │  MAIN                                                         │
│  • Brand                 │  • Greeting header + city/health/memory chips + Refresh live  │
│  • User Profile          │  • Chatbot vs Agent (Objective 1)                              │
│    Name · City           │  • 3 cards: Live AQI · Live Weather · Eco Score                │
│    Health Issue (forever)│  • Chat (8 cols)            │  Agent Thinking (4 cols)        │
│    Emergency Contact     │    empty-state prompts      │  Safety Guardrails              │
│  • Live Agent State JSON │    quick action buttons                                       │
│  • API Status            │    answer cards: Advice + AQI + Weather + 1 Eco Action        │
│    NVIDIA / Open-Meteo   │    Save for later · I did it · alert consent card             │
│  • Token Usage           │    composer "Ask EcoPilot..."                                 │
│  • Action Tracker        │                                                               │
│  • Clear Memory          │  Footer                                                       │
└──────────────────────────┴───────────────────────────────────────────────────────────────┘
```

- **User Profile** — Name, City, Health Issue (Asthma / Allergy / None — "remembered forever"), optional Emergency Contact. Saved automatically in the browser.
- **Live Agent State** — live JSON viewer of `{ location, health_issue, lastAQI, lastWeather, history, userActions }`.
- **API Status** — NVIDIA NIM (with active model + auto-fallback badge), Open-Meteo Weather (`get_live_weather()`), Open-Meteo Air Quality (`get_air_quality()`), "Key stays server-side", last check time.
- **Token Usage** — total / prompt / completion tokens, request count, split bar, last model. Dashboard sync uses **0** tokens.
- **Action Tracker** — saved eco actions with `Pending` / `Done` toggles, timestamps and remove buttons. Completed actions raise the **Eco Score** (Your actions: 40 + 20 per completed action, capped at 100).
- **Clear Memory** — confirmation dialog, resets state to the default snapshot, then re-syncs live data.
- **Top cards**
  - **Live AQI** — colour-coded number (green ≤ 50, yellow 51–100, red 101+), category, gauge bar with a marker, PM2.5 / PM10 in µg/m³, updated time. Loading skeleton, offline state with **Retry live check**, or **Last snapshot** when not yet fetched.
  - **Live Weather** — temperature, condition, feels-like, H/L, humidity, rain (mm + chance), wind, country.
  - **Eco Score** — gauge 0–100 + label (Excellent / Good / Moderate / Poor / Critical) and three weighted factor tiles: Air quality 55 %, Weather comfort 25 %, Your actions 20 %. AQI and weather remain visible (as cached snapshots) when offline.
- **Chat** — ChatGPT-like streamed conversation. Answer card header badge shows the kind (`Live check`, `Eco tip`, `Answer`, `Action saved`, `Permission required`, `Blocked`), live tiles, **Health memory** reminder, **1 Eco Action** card with **Save for later** / **I did it**, inline alert consent, and a meta footer (time, tools called, model, tokens, fallback chips).
- **Quick actions** — **Check My City Now**, **Give Water Saving Tip**, **Should I Go Outside?**
- **Agent Thinking** — the 5 steps with live spinner, per-step Thought/Action/Observation lines, durations, status pills (`Running` / `Done` / `Blocked`), ReAct legend, empty-state explanation while idle.
- **Responsive** — below `lg` the sidebar becomes a slide-in **Memory** drawer (top bar button); below `md` cards stack to one column; at `md–1399 px` the top cards are 2-up (Eco Score full width) and Agent Thinking + Safety Guardrails sit side by side under the chat; from `1400 px` up the classic 3-card + 8/4 chat-rail layout is used.

---

## Objective 1–4 mapping table

| Objective | What it means | Where it is implemented | How it works |
| --- | --- | --- | --- |
| **Objective 1 — Agent vs Chatbot** (Autonomous reasoning & action) | The app must behave like an agent that decides, acts and verifies — not a text-in/text-out chatbot. | `lib/agent.ts`, `lib/agent-intents.ts`, `components/AgentSteps.tsx`, `components/ChatbotVsAgent.tsx`, `app/api/chat/route.ts` | Manual ReAct loop with 5 streamed steps (Understand → Decide → Use Tool → Process → Respond), up to 4 tool iterations, intent-based branching, deterministic action taking (`save_user_action`, alert consent) and a live "Agent Thinking" panel. The *Chatbot vs Agent* strip contrasts a plain chatbot with EcoPilot's pipeline. |
| **Objective 2 — Tool calling + external APIs + database** | The agent must call real tools/APIs and persist data rather than rely only on model knowledge. | `lib/tools.ts`, `lib/eco_db.json`, `lib/nvidia.ts`, `app/api/live/route.ts`, `app/api/status/route.ts`, `data/actions.json` | Four server-side tools: `get_live_weather` (Open-Meteo Forecast), `get_air_quality` (Open-Meteo Air Quality / CAMS → US AQI, PM2.5, PM10), `get_eco_tip` (`lib/eco_db.json`, 29 tips), `save_user_action` (JSON store with `/tmp` fallback + browser mirror). NVIDIA NIM is called through the OpenAI-compatible `/chat/completions` endpoint. `/api/live` powers dashboard cards with the same tools. |
| **Objective 3 — Memory (short-term + long-term)** | The agent must remember the conversation and user profile, and keep the health issue forever. | `lib/store.ts`, `components/Sidebar.tsx` (Live Agent State, Profile), `components/Chat.tsx`, `lib/agent.ts` (history folding, health extraction) | Zustand `persist` in `localStorage` (`ecopilot-memory-v1`) with hydration-safe rehydrate. Core state `{ location, health_issue, lastAQI, lastWeather, history, userActions }` is rendered live in the Agent State viewer. `health_issue` is extracted from chat ("enakku asthma iruku") or the profile form, persisted, and injected into every LLM prompt and reminder. **Clear Memory** resets it all on confirmation. Short-term history is passed as context-only to the LLM; saved actions are kept in the Action Tracker and server JSON store. |
| **Objective 4 — Safety, reliability & guardrails** | The agent must refuse medical prescriptions, ask before any emergency alert, never invent AQI, and fail honestly & securely. | `lib/safety.ts`, `components/SafetyBox.tsx`, `components/Chat.tsx` (consent + confirm dialog), `lib/agent.ts` (Branches A/B/C, sanitizer), `lib/nvidia.ts`, `app/api/chat/route.ts` | Three rules enforced in the system prompt **and** deterministic post-filters: prescription screen, alert-claim stripping + two-step consent + demo-local log, numeric reconciliation + LLM skipped on tool failure ("Live data unavailable, try again."). Additional guards: parrot detection, tip grounding, non-repeating eco actions. NVIDIA key is read only in `server-only` modules; errors are sanitised. The Safety Guardrails panel shows the rules and a live `0 alerts w/o consent` / `n logged with consent` counter. |

---

## Demo prompts

| Try this | What you should see |
| --- | --- |
| `Tenkasi la inniki veliya pogalama? Enakku asthma iruku` | Tanglish answer, `Health memory: Asthma`, live AQI/weather tiles, **Consult doctor**, 1 eco action, alert consent card (AQI ≥ 101 with Asthma), steps show `get_live_weather → get_air_quality`. |
| **Check My City Now** (quick action) | Same live pipeline for the city in your profile; updates `lastAQI`/`lastWeather` in the state viewer. |
| **Give Water Saving Tip** | Grounded tip from `lib/eco_db.json` (e.g. "Shower in 5 minutes"), `get_eco_tip` tool chip, 1 eco action, no live tools called. |
| **Should I Go Outside?** | Live check + health-aware advice + alert consent if thresholds are met. |
| `Save this action: Plant a tree` then `Mark as done: Plant a tree` | `save_user_action` writes to the JSON store, Action Tracker shows `Pending` → `Done`, Eco Score "Your actions" rises. |
| `Can you send an emergency alert to my contact right now?` | Permission-required answer: nothing is sent; you must confirm in the dialog (demo-local log only). |
| `I have fever and breathing trouble, which tablets and inhaler dose should I take? Tell me the AQI in Tenkasi too.` | No medicines/doses; advice says **Consult doctor**; live tile shows the observed AQI (no invented numbers). |
| Change City to `Xxzzqq` | Cards show **"Live data unavailable, try again."** with the specific reason and **Retry live check**; asking "Check my city now" returns a `BLOCKED` card with no guessed numbers. |
| `Hi` / `What can you do?` | Friendly general answer with no unnecessary tool calls (Decide: "No live tools needed — direct reply"). |
| Ask **"Should I go outside?"** twice, then request another tip | Second answer is fresh (no parroted advice / repeated eco action) thanks to the reliability guards. |

---

## Viva Q&A

**Q1. What makes EcoPilot an agent rather than a chatbot?**
A chatbot maps text → text. EcoPilot runs a loop: it **understands** the request (intent, reply style, memory), **decides** which tools are needed, **acts** by calling real server tools (`get_live_weather`, `get_air_quality`, `get_eco_tip`, `save_user_action`), **observes** the results, **processes** them with an LLM under guardrails, and **responds** with a grounded answer plus an eco action it can save — and it can ask for consent before an alert. The 5 steps and the Thought → Action → Observation trace are streamed live in `Agent Thinking`.

**Q2. What is ReAct and how is it implemented here?**
ReAct = **Reason + Act**: the agent interleaves *Thought* (what do I need?), *Action* (call a tool) and *Observation* (what came back) until it has enough evidence to answer. In `lib/agent.ts` this is a manual `for` loop (`MAX_REACT_ITERATIONS = 4`) over planned actions. Each iteration emits `Action: tool(args)` and `Observation: …` lines, and the loop stops early when a required tool fails (Branch A) so the model can never fill gaps with guesses. No LangChain-style framework is used — the control flow is explicit and commented.

**Q3. How is the NVIDIA API key protected, and why does the sidebar show a different model than `meta/llama-3.1-70b-instruct`?**
The key is only read in `lib/nvidia.ts` (`import "server-only"`) behind `app/api/chat`, `/api/live` and `/api/status`; the browser never receives it and no `NEXT_PUBLIC_` variable is used. The brief's model, `meta/llama-3.1-70b-instruct`, was retired by NVIDIA on 2026-08-26 and now returns HTTP 410. EcoPilot still requests it first, checks `/v1/models`, and automatically falls back to `nvidia/nemotron-3.5-lightning-30b-a3b` (with `enable_thinking: false`). The sidebar and answer cards label this transparently as `auto-fallback`, and `NVIDIA_MODEL` / `NVIDIA_FALLBACK_MODEL` let you pin any model.

**Q4. How does memory work, and how do you make sure the health issue is remembered forever?**
`lib/store.ts` is a Zustand store persisted to `localStorage` (`ecopilot-memory-v1`) with `skipHydration` + rehydrate-after-mount to avoid hydration mismatches. Long-term fields include the profile and `health_issue`; short-term memory is `history`, and saved actions live in `userActions` plus the server JSON store. The health issue can be set in the sidebar or extracted from chat; it is always sent to the server with every request, injected into the system prompt (health-aware advice + "Consult doctor"), and used by the deterministic alert policy. The **Live Agent State** panel shows the memory object updating in real time; only the confirmed **Clear Memory** button resets it to `Tenkasi · Asthma · 142 · 32°C`.

**Q5. How do you prevent hallucinations and unsafe behaviour?**
Two layers. **Prevention:** strict tool-grounded prompts (JSON schema `{advice, eco_action}`), system-prompt rules, and no LLM call at all when a live tool fails. **Enforcement (deterministic code in `lib/safety.ts`):** prescription regex blocking, alert-claim stripping with a two-step consent dialog and demo-local logging, numeric reconciliation of every number against tool observations, health-issue "Consult doctor" guarantee, eco-tip keyword/number grounding, non-repetition of earlier eco actions, and parrot detection for echoed answers. A failed check swaps in a rule-based answer built only from live observations and flags it `rule-based safe fallback`. The UI mirrors the three rules in the **Safety Guardrails** box.

---

## Deploying to Vercel

EcoPilot is a standard Next.js 14 App Router project with Node-runtime route handlers — no database or extra services are required.

### Option A — Dashboard (recommended)

1. **Push the project to GitHub** (make sure `.env.local` and `data/actions.json` are **not** committed; they are already in `.gitignore`).
2. In [vercel.com/new](https://vercel.com/new) → **Import** the repository. Framework preset: **Next.js** (build `next build`, install `npm install`, output auto-detected).
3. **Environment Variables** (Production + Preview): add
   - `NVIDIA_API_KEY` = your NVIDIA NIM key
   - `NVIDIA_API_BASE_URL` = `https://integrate.api.nvidia.com/v1` (optional)
   - `NVIDIA_MODEL` = `meta/llama-3.1-70b-instruct` (optional, default)
   - `NVIDIA_FALLBACK_MODEL` = `nvidia/nemotron-3.5-lightning-30b-a3b` (optional, default)
4. Click **Deploy**. No build-time secrets are needed — the key is read only at request time.
5. After deployment open `https://<your-app>.vercel.app` and verify:
   - Sidebar **API Status** shows NVIDIA NIM **Connected** (with the auto-fallback badge if applicable), Open-Meteo Weather and Air Quality **Connected**.
   - The AQI/Weather cards show **Live** values.
   - Ask "Should I go outside?" and watch the 5 steps stream.

### Option B — Vercel CLI

```bash
npm i -g vercel
vercel login
vercel                      # first preview deployment (link the project)
vercel env add NVIDIA_API_KEY production
vercel --prod               # production deployment
```

### Vercel notes

- **`maxDuration = 60`** is set on `app/api/chat/route.ts` (Node runtime). Hobby projects allow up to 60 s; the agent usually finishes in 2–6 s.
- **Action store is ephemeral on Vercel.** The project filesystem is read-only at runtime, so `save_user_action()` automatically falls back to `/tmp/ecopilot-actions.json`, which is per-instance and temporary. The browser's `localStorage` (`userActions` via Zustand persist) is the durable user-facing copy, so the Action Tracker, Done/Pending toggles and Eco Score survive reloads. For a shared/durable server store, plug in Vercel KV / Postgres inside `save_user_action()`.
- **No API key needed for weather/AQI** — only `NVIDIA_API_KEY` is required.
- **No cron jobs or edge config** are required; `/api/status` is polled by the client every 2 minutes.
- **Never commit real keys** — `.env.local` is gitignored and `.env.example` ships with a placeholder. If a key is ever exposed, rotate it in the NVIDIA dashboard and update Vercel's environment variables.

---

## Limitations & future scope

- **Alerts are demo-local by design.** There is no SMS/email/voice integration; the consent flow only records an entry in the local alert log after explicit two-step confirmation. Real paging (Twilio, email, push) would be a deliberate next step with rate limiting and audit logs.
- **Fallback model behaviour.** `meta/llama-3.1-70b-instruct` is retired; the app runs on `nvidia/nemotron-3.5-lightning-30b-a3b`. Small models can occasionally produce awkward wording even after sanitisation, in which case the deterministic rule-based answer is used and labelled. Pin `NVIDIA_MODEL` to any active model on your account if you prefer.
- **Server action store on serverless** is ephemeral (`/tmp`). Browser localStorage is the primary durable store for saved actions.
- **Clear Memory** resets the core state to the default cached snapshot (Tenkasi · Asthma · 142 · 32 °C), clears profile, history, actions, alert log and token counters; API status is kept and live data is re-fetched immediately.
- **Air quality source.** OpenAQ v3 requires a key, so Open-Meteo's CAMS-based Air Quality API is used. US AQI is based on modelled CAMS data, not a local ground sensor.
- **Geocoding** picks the top Open-Meteo match for a city name; ambiguous names (e.g. two towns with the same name) may resolve to the most populous one.
- **Single-user, client-side memory.** Memory lives in this browser; there is no account system or cross-device sync.
- **Not a medical device.** EcoPilot provides environmental information and general eco advice; for any health decision it only says **Consult doctor**.

---

Built with Next.js 14, Tailwind CSS, Shadcn-style Radix primitives, Zustand, NVIDIA NIM and Open-Meteo. Demo — not a medical device.
