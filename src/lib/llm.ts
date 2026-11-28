// Server-only streaming engine shared by /api/chat and /api/council.
// Talks to any OpenAI-compatible provider and normalises reasoning, content,
// web-search tool activity, usage and rate-limit headers.
import { PROVIDERS, type Head } from "./models";

export interface InMessage {
  role: "user" | "assistant";
  content: string;
}

export interface UsageOut {
  prompt: number;
  completion: number;
  reasoning: number;
  completionTime: number | null;
  firstTokenMs: number | null;
  totalMs: number;
}

export interface Limits {
  requestsLimit: number | null;
  requestsRemaining: number | null;
  tokensLimit: number | null;
  tokensRemaining: number | null;
  requestsReset: string | null;
  tokensReset: string | null;
}

/** A web tool step: a search (with results) or a page Hydra opened. */
export interface ToolStep {
  index: number;
  kind: "search" | "open" | "find";
  query?: string;
  results: { title: string; url: string }[];
}

export class HeadError extends Error {
  constructor(
    message: string,
    public status: number,
    public retryAfterMs = 0,
  ) {
    super(message);
  }
}

export const MAX_HISTORY = 30;
const MAX_CHARS = 24000;

export function sanitize(messages: InMessage[]): InMessage[] {
  return (messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-MAX_HISTORY)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }));
}

function readLimits(h: Headers): Limits {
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

function toolStep(t: Record<string, unknown>): ToolStep | null {
  const type = String(t.type ?? "");
  const kind = type === "browser_search" ? "search" : type === "browser.open" ? "open" : type === "browser.find" ? "find" : null;
  if (!kind) return null;
  let query: string | undefined;
  try {
    const args = typeof t.arguments === "string" ? JSON.parse(t.arguments) : t.arguments;
    if (args && typeof args.query === "string") query = args.query;
    if (args && typeof args.pattern === "string") query = args.pattern;
  } catch {}
  const sr = t.search_results as { results?: unknown[] } | unknown[] | undefined;
  const raw = (Array.isArray(sr) ? sr : sr?.results) ?? [];
  const results = (raw as { title?: string; url?: string }[])
    .filter((r) => r && typeof r.url === "string" && /^https?:\/\//.test(r.url))
    .slice(0, 6)
    .map((r) => ({ title: (r.title || "").trim().slice(0, 140), url: r.url! }));
  return { index: Number(t.index ?? 0), kind, query, results };
}

export interface StreamOptions {
  signal: AbortSignal;
  web?: boolean;
  maxTokens?: number;
  effort?: "low" | "medium" | "high";
  startedAt?: number;
  onMeta?: (limits: Limits) => void;
  onReasoning?: (d: string) => void;
  onContent?: (d: string) => void;
  onTool?: (step: ToolStep) => void;
}

/** Stream one head's answer. Throws HeadError before any output if the head can't answer. */
export async function streamHead(head: Head, system: string, messages: InMessage[], o: StreamOptions) {
  const provider = PROVIDERS[head.provider];
  const key = process.env[provider.envKey];
  if (!key) throw new HeadError(`${provider.label} key is not configured`, 401);
  const started = o.startedAt ?? Date.now();

  const body: Record<string, unknown> = {
    model: head.model,
    stream: true,
    stream_options: { include_usage: true },
    messages: [{ role: "system", content: system }, ...messages],
    temperature: 0.7,
    max_completion_tokens: o.maxTokens ?? 8192,
  };
  if (head.provider === "groq" && head.reasoning) body.reasoning_effort = o.effort ?? "medium";
  if (o.web && head.web) {
    body.tools = [{ type: "browser_search" }];
    body.tool_choice = "auto";
  }

  const res = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
    signal: o.signal,
  });
  if (!res.ok || !res.body) {
    let error = `${provider.label} error ${res.status}`;
    try {
      const j = await res.json();
      error = j?.error?.message ?? j?.[0]?.error?.message ?? error;
    } catch {}
    const ra = Number(res.headers.get("retry-after"));
    throw new HeadError(error, res.status, Number.isFinite(ra) && ra > 0 ? ra * 1000 : 0);
  }
  const limits = readLimits(res.headers);
  o.onMeta?.(limits);

  let firstTokenAt = 0;
  let usage: UsageOut | null = null;
  let content = "";
  const seenTools = new Set<string>();
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";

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
        o.onReasoning?.(delta.reasoning);
      }
      if (delta?.content) {
        if (!firstTokenAt) firstTokenAt = Date.now();
        content += delta.content;
        o.onContent?.(delta.content);
      }
      if (Array.isArray(delta?.executed_tools)) {
        for (const t of delta.executed_tools) {
          const step = toolStep(t);
          if (!step) continue;
          const sig = `${step.index}:${step.kind}:${step.results.length}`;
          if (seenTools.has(sig)) continue;
          seenTools.add(sig);
          o.onTool?.(step);
        }
      }
      if (chunk.usage) {
        const u = chunk.usage;
        usage = {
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
  return { usage, limits, content };
}

/** NDJSON streaming response helper. */
export function ndjson(run: (send: (obj: unknown) => void) => Promise<void>) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
        } catch {}
      };
      try {
        await run(send);
      } catch (e) {
        send({ t: "err", error: e instanceof Error ? e.message : "Something went wrong" });
      }
      send({ t: "done" });
      try {
        controller.close();
      } catch {}
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}

export const WEB_RULE = `You can search the live web with the browser_search tool. Use it whenever a question depends on current or recent information (news, weather, sports results, prices, releases, schedules, people's current roles, anything after your training data) or when you are not sure of a fact. Prefer reliable sources.
Freshness matters: today's date is given above. For "latest", "current", "most recent", "this year" or "today" questions, include the current year (or month) in your search, check each source's date, and trust the newest reliable source. Your own memory of "the latest" is likely out of date. If the results look old, search again with the date. Mention the date of the event or data when it helps.
After searching, answer directly and concisely.`;

export const NO_WEB_RULE = `You cannot browse the web in this reply. If the user asks for live or very recent information (weather, news, scores, prices), say briefly that live search is off and give the best general guidance you can.`;
