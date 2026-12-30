import { NextRequest } from "next/server";
import { fallbackChain, getHead } from "@/lib/models";
import { buildSystemPrompt, type CustomPersonaInput, type Language } from "@/lib/personas";
import { guard, publicError, readJson } from "@/lib/guard";
import { estimateTokens, fitHistory, HEAD_NO_WEB_RULE, HeadError, ndjson, NO_WEB_RULE, sanitize, streamHead, WEB_BUSY_RULE, WEB_RULE, type InMessage } from "@/lib/llm";

const MAX_BODY = 4_000_000; // Vercel itself stops at 4.5 MB

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface Body {
  messages: InMessage[];
  headId: string;
  personaId: string;
  lang: Language;
  persona?: CustomPersonaInput | null; // user-made persona
  memory?: string[] | null; // facts the user asked Hydra to remember
  auto?: boolean; // allow switching heads (rate limits, or to a web-capable head)
  web?: boolean; // live web search
  voice?: boolean; // live voice call: short spoken replies
}

export async function POST(req: NextRequest) {
  const refused = guard(req, "chat", MAX_BODY);
  if (refused) return refused;
  const body = await readJson<Body>(req, MAX_BODY);
  if (body instanceof Response) return body;
  const messages = sanitize(body.messages);
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return Response.json({ error: "Last message must be from the user" }, { status: 400 });
  }
  const web = body.web !== false;
  const base =
    buildSystemPrompt(body.personaId ?? "hydra", body.lang ?? "en", { custom: body.persona, memory: body.memory }) +
    (body.voice
      ? `\n\nTHIS IS A LIVE VOICE CALL. Your reply will be spoken aloud. Talk like a friendly person on a phone call: short natural sentences, usually 1 to 3 (max about 60 words) unless the user asks for detail. No Markdown, lists, tables, code, emojis, URLs or citation marks. Say numbers and symbols the way people speak them. If you searched the web, just say what you found ("According to BBC..."). End with a natural follow-up only when it helps.`
      : "");
  const chain = body.auto === false ? [getHead(body.headId)] : fallbackChain(body.headId, web);

  return ndjson(async (send) => {
    const started = Date.now();
    let lastError = "No model available";
    for (const head of chain) {
      const canBrowse = web && head.web;
      const system = `${base}\n\n${canBrowse ? WEB_RULE : !web ? NO_WEB_RULE : head === chain[0] ? HEAD_NO_WEB_RULE : WEB_BUSY_RULE}`;
      const fit = fitHistory(messages, estimateTokens(system));
      let streamed = false;
      try {
        const { usage } = await streamHead(head, system, fit.messages, {
          signal: req.signal,
          web: canBrowse,
          startedAt: started,
          onMeta: (limits) => send({ t: "meta", head: head.id, model: head.model, web: canBrowse, dropped: fit.dropped, limits }),
          onReasoning: (d) => {
            streamed = true;
            send({ t: "r", d });
          },
          onContent: (d) => {
            streamed = true;
            send({ t: "c", d });
          },
          onTool: (step) => send({ t: "tool", step }),
        });
        if (usage) send({ t: "usage", ...usage });
        return;
      } catch (e) {
        if (req.signal.aborted) return;
        lastError = e instanceof HeadError ? e.message : publicError(0);
        // Once text has streamed we can't silently switch heads.
        if (streamed) {
          send({ t: "err", error: lastError });
          return;
        }
        const status = e instanceof HeadError ? e.status : 0;
        send({ t: "skip", head: head.id, status, error: lastError });
        if (status === 400) break; // our request was bad; other heads would fail too
      }
    }
    send({ t: "err", error: lastError });
  });
}
