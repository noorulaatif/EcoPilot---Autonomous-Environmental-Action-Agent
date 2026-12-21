import { NextRequest, NextResponse } from "next/server";

import { runAgent } from "@/lib/agent";
import type { AgentEvent, ChatRequestBody, HealthIssue } from "@/lib/types";

/**
 * POST /api/chat
 * ─────────────────────────────────────────────────────────────────────────────
 * The ONLY endpoint the browser calls for conversations. The NVIDIA API key
 * never leaves this server route.
 *
 * Request  : ChatRequestBody  ({ message, profile, context })
 * Response : NDJSON stream (application/x-ndjson), one JSON event per line:
 *   { type: "step",  step }     – live Agent Thinking Step upserts (1..5)
 *   { type: "state", patch }    – state patches (memory, AQI, weather, actions…)
 *   { type: "usage", usage }    – NVIDIA token usage
 *   { type: "message", message} – the final assistant answer
 *   { type: "error", error }    – fatal error text
 *   { type: "done" }            – stream finished
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function asString(value: unknown, max = 200): string {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "";
}

function parseBody(raw: unknown): ChatRequestBody | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const message = asString(obj.message, 1200);
  if (!message) return null;

  const p = (obj.profile ?? {}) as Record<string, unknown>;
  const healthRaw = asString(p.health_issue, 20);
  const health_issue: HealthIssue =
    healthRaw === "Asthma" || healthRaw === "Allergy" || healthRaw === "None" ? healthRaw : "Asthma";

  const ctx = (obj.context ?? {}) as Record<string, unknown>;
  const history = Array.isArray(ctx.history)
    ? (ctx.history as unknown[])
        .filter((h): h is { role: string; content: string } => {
          if (!h || typeof h !== "object") return false;
          const item = h as Record<string, unknown>;
          return (
            (item.role === "user" || item.role === "assistant") &&
            typeof item.content === "string" &&
            item.content.trim().length > 0
          );
        })
        .slice(-8)
        .map((h) => ({ role: h.role as "user" | "assistant", content: h.content.slice(0, 1200) }))
    : [];

  const userActions = Array.isArray(ctx.userActions)
    ? (ctx.userActions as unknown[])
        .filter((a): a is { action: string; status: string } => {
          if (!a || typeof a !== "object") return false;
          const item = a as Record<string, unknown>;
          return typeof item.action === "string";
        })
        .slice(-20)
        .map((a) => ({
          action: a.action.slice(0, 240),
          status: (a.status === "Done" ? "Done" : "Pending") as "Done" | "Pending",
        }))
    : [];

  return {
    message,
    profile: {
      name: asString(p.name, 40),
      city: asString(p.city, 60) || "Tenkasi",
      health_issue,
      emergency_contact: asString(p.emergency_contact, 80),
    },
    context: {
      history,
      userActions,
      lastSuggestedAction: asString(ctx.lastSuggestedAction, 240) || null,
    },
  };
}

export async function POST(req: NextRequest) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const body = parseBody(raw);
  if (!body) {
    return NextResponse.json({ error: "A non-empty `message` is required." }, { status: 400 });
  }

  const encoder = new TextEncoder();
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: AgentEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          closed = true;
        }
      };

      try {
        await runAgent(body, send);
      } catch (err) {
        // Never leak stack traces or secrets to the client.
        console.error("[api/chat] agent error:", err);
        send({
          type: "error",
          error: "Something went wrong while running EcoPilot. Please try again.",
        });
      }
      send({ type: "done" });
      if (!closed) {
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      endpoint: "POST /api/chat",
      description:
        "Streams NDJSON events from the EcoPilot ReAct agent: step, state, usage, message, error, done.",
    },
    { status: 200 }
  );
}
