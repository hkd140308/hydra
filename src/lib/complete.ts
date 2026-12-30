// Server-only: one complete (non-streaming) answer from the first head that gives a usable one.
import { logProvider, publicError, withTimeout } from "./guard";
import { toolStep, type ToolStep, type UsageOut } from "./llm";
import { getHead, PROVIDERS } from "./models";

export interface Page {
  url: string;
  title: string;
  text: string;
}

export class CompleteError extends Error {
  constructor(
    message: string,
    public status: number,
    public retryAfterS = 0,
  ) {
    super(message);
  }
}

interface Options<T> {
  /** head ids, best first */
  order: string[];
  system: string;
  user: string;
  maxTokens: number;
  json?: boolean;
  /** require a live web search (only heads that can browse are used) */
  web?: boolean;
  effort?: "low" | "medium";
  signal: AbortSignal;
  /** Check and clean the model's text. Throw to try the next head. */
  parse: (text: string, pages: Page[]) => T;
}

type RawTool = Record<string, unknown> & { output?: unknown; search_results?: { results?: unknown[] } | unknown[] };

/** Every page the search service says it returned, with whatever text came with it. */
export function readPages(tools: RawTool[]): Page[] {
  const pages = new Map<string, Page>();
  for (const t of tools) {
    const sr = t.search_results;
    const results = ((Array.isArray(sr) ? sr : sr?.results) ?? []) as { url?: unknown; title?: unknown; content?: unknown }[];
    const urls = results.filter((r) => typeof r?.url === "string" && /^https?:\/\//.test(r.url));
    for (const r of urls) {
      const url = r.url as string;
      const cur = pages.get(url) ?? { url, title: "", text: "" };
      cur.title ||= typeof r.title === "string" ? r.title.trim().slice(0, 140) : "";
      if (typeof r.content === "string") cur.text += ` ${r.content}`;
      // An opened page has one result and its text in `output`.
      if (urls.length === 1 && typeof t.output === "string") cur.text += ` ${t.output}`;
      pages.set(url, cur);
    }
  }
  return [...pages.values()];
}

/** First {...} in a reply, tolerating prose or code fences around it. */
export function looseJson(text: string): Record<string, unknown> {
  const m = text.match(/\{[\s\S]*\}/);
  const v = JSON.parse(m ? m[0] : text);
  if (!v || typeof v !== "object") throw new Error("not an object");
  return v;
}

export async function complete<T>(o: Options<T>): Promise<{ data: T; head: string; usage: UsageOut; tools: ToolStep[] }> {
  const signal = withTimeout(o.signal, 52_000);
  const heads = [...new Set(o.order)].map(getHead).filter((h, i, a) => (!o.web || h.web) && a.indexOf(h) === i);
  let last = new CompleteError(publicError(0), 503);
  for (const head of heads) {
    const provider = PROVIDERS[head.provider];
    const key = process.env[provider.envKey];
    if (!key) {
      last = new CompleteError(publicError(401), 503);
      continue;
    }
    const started = Date.now();
    const body: Record<string, unknown> = {
      model: head.model,
      messages: [
        { role: "system", content: o.system },
        { role: "user", content: o.user },
      ],
      temperature: 0.3,
      max_completion_tokens: o.maxTokens,
    };
    if (head.reasoning) body.reasoning_effort = o.effort ?? "low";
    if (o.web) {
      body.tools = [{ type: "browser_search" }];
      body.tool_choice = "required";
    } else if (o.json) body.response_format = { type: "json_object" };

    let res: Response;
    try {
      res = await fetch(`${provider.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify(body),
        signal,
      });
    } catch {
      if (signal.aborted) throw new CompleteError(o.signal.aborted ? "Stopped." : "That step took too long. Try it again.", 504);
      continue;
    }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      logProvider(`lab/${head.id}`, res.status, String(j?.error?.message ?? ""));
      const ra = Number(res.headers.get("retry-after"));
      const wait = Number.isFinite(ra) && ra > 0 ? Math.ceil(ra) : 0;
      // Report the shortest wait among busy heads.
      if (last.status !== 429 || (res.status === 429 && wait && wait < last.retryAfterS)) last = new CompleteError(publicError(res.status), res.status === 429 ? 429 : 503, wait);
      continue;
    }
    const msg = j.choices?.[0]?.message ?? {};
    const raw = (Array.isArray(msg.executed_tools) ? msg.executed_tools : []) as RawTool[];
    try {
      const data = o.parse(String(msg.content ?? ""), readPages(raw));
      const u = j.usage ?? {};
      return {
        data,
        head: head.id,
        tools: raw.map(toolStep).filter((t): t is ToolStep => !!t),
        usage: {
          prompt: u.prompt_tokens ?? 0,
          completion: u.completion_tokens ?? 0,
          reasoning: u.completion_tokens_details?.reasoning_tokens ?? 0,
          completionTime: u.completion_time ?? null,
          firstTokenMs: null,
          totalMs: Date.now() - started,
        },
      };
    } catch {
      last = new CompleteError("The answer came back in a form Hydra couldn't use. Try this step again.", 502);
    }
  }
  throw last;
}
