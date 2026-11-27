import { NextRequest } from "next/server";
import { fallbackChain, PROVIDERS, type Head } from "@/lib/models";
import { buildSystemPrompt, type Language } from "@/lib/personas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface InMessage {
  role: "user" | "assistant";
  content: string;
}

interface Body {
  messages: InMessage[];
  headId: string;
  personaId: string;
  lang: Language;
  auto?: boolean; // allow falling back to other heads
}

const MAX_HISTORY = 30;
const MAX_CHARS = 24000;

function sanitize(messages: InMessage[]): InMessage[] {
  return messages
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-MAX_HISTORY)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }));
}

function readLimits(h: Headers) {
  const n = (k: string) => {
    const v = h.get(k);
    return v == null ? null : Number(v);
  };
  return {
    requestsLimit: n("x-ratelimit-limit-requests"),
    requestsRemaining: n("x-ratelimit-remaining-requests"),
    tokensLimit: n("x-ratelimit-limit-tokens"),
    tokensRemaining: n("x-ratelimit-remaining-tokens"),
    requestsReset: h.get("x-ratelimit-reset-requests"),
    tokensReset: h.get("x-ratelimit-reset-tokens"),
  };
}

async function callHead(head: Head, system: string, messages: InMessage[], signal: AbortSignal) {
  const provider = PROVIDERS[head.provider];
  const key = process.env[provider.envKey];
  if (!key) return { ok: false as const, status: 401, error: `${provider.label} key is not configured` };

  const body: Record<string, unknown> = {
    model: head.model,
    stream: true,
    stream_options: { include_usage: true },
    messages: [{ role: "system", content: system }, ...messages],
    temperature: 0.7,
    max_completion_tokens: 8192,
  };
  if (head.provider === "groq" && head.reasoning) body.reasoning_effort = "medium";

  const res = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) {
    let error = `${provider.label} error ${res.status}`;
    try {
      const j = await res.json();
      error = j?.error?.message ?? j?.[0]?.error?.message ?? error;
    } catch {}
    return { ok: false as const, status: res.status, error };
  }
  return { ok: true as const, res };
}

export async function POST(req: NextRequest) {
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }
  const messages = sanitize(body.messages ?? []);
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return new Response("Last message must be from the user", { status: 400 });
  }
  const system = buildSystemPrompt(body.personaId ?? "hydra", body.lang ?? "en");
  const chain = body.auto === false ? fallbackChain(body.headId).slice(0, 1) : fallbackChain(body.headId);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
      const started = Date.now();
      let lastError = "No model available";

      for (const head of chain) {
        let result;
        try {
          result = await callHead(head, system, messages, req.signal);
        } catch (e) {
          if (req.signal.aborted) break;
          lastError = e instanceof Error ? e.message : String(e);
          continue;
        }
        if (!result.ok) {
          lastError = result.error;
          send({ t: "skip", head: head.id, status: result.status, error: result.error });
          // 400 = our request was bad; other heads would fail too
          if (result.status === 400) break;
          continue;
        }

        send({ t: "meta", head: head.id, model: head.model, limits: readLimits(result.res.headers) });
        let firstTokenAt = 0;
        let usage: Record<string, unknown> | null = null;
        const reader = result.res.body!.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            const lines = buf.split("\n");
            buf = lines.pop() ?? "";
            for (const line of lines) {
              const s = line.trim();
              if (!s.startsWith("data:")) continue;
              const data = s.slice(5).trim();
              if (data === "[DONE]") continue;
              let chunk;
              try {
                chunk = JSON.parse(data);
              } catch {
                continue;
              }
              const delta = chunk.choices?.[0]?.delta;
              if (delta?.reasoning) {
                if (!firstTokenAt) firstTokenAt = Date.now();
                send({ t: "r", d: delta.reasoning });
              }
              if (delta?.content) {
                if (!firstTokenAt) firstTokenAt = Date.now();
                send({ t: "c", d: delta.content });
              }
              if (chunk.usage) {
                // Some providers repeat usage across chunks: keep only the latest.
                const u = chunk.usage;
                usage = {
                  t: "usage",
                  prompt: u.prompt_tokens ?? 0,
                  completion: u.completion_tokens ?? 0,
                  reasoning: u.completion_tokens_details?.reasoning_tokens ?? 0,
                  completionTime: u.completion_time ?? null,
                  firstTokenMs: firstTokenAt ? firstTokenAt - started : null,
                  totalMs: Date.now() - started,
                };
              }
            }
          }
        } catch (e) {
          if (!req.signal.aborted) send({ t: "err", error: e instanceof Error ? e.message : "Stream interrupted" });
        }
        if (usage) send(usage);
        send({ t: "done" });
        controller.close();
        return;
      }

      send({ t: "err", error: lastError });
      send({ t: "done" });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}
