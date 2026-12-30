import { NextRequest } from "next/server";
import { guard, readJson, withTimeout } from "@/lib/guard";
import { getHead, PROVIDERS } from "@/lib/models";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SYSTEM = `You maintain a tiny long-term memory about the USER for an AI assistant.
From the user's latest message, extract durable personal facts or preferences worth remembering for future conversations
(name, what they study/work on, goals, exams and their dates, location, likes/dislikes, how they want answers, languages, important people/projects).
Rules:
- Only facts the user states about THEMSELVES (or explicitly asks to remember). Ignore questions, general knowledge, and one-off requests.
- Each fact: short third-person sentence starting with "User" or "User's", max 15 words, in English.
- Skip anything already in KNOWN FACTS. If a new fact updates a known one, return it in "replaces" with the old fact's exact text.
- Never store passwords, OTPs, card/bank numbers, ID numbers or other secrets.
Return ONLY JSON: {"facts": [string], "replaces": [{"old": string, "new": string}]}. Empty arrays if nothing.`;

export async function POST(req: NextRequest) {
  const refused = guard(req, "memory", 100_000);
  if (refused) return refused;
  const key = process.env.GROQ_API_KEY;
  if (!key) return Response.json({ facts: [], replaces: [] });
  const body = await readJson<{ text?: unknown; known?: unknown }>(req, 100_000);
  if (body instanceof Response) return body;
  const { text, known } = body;
  if (typeof text !== "string" || !text.trim()) return Response.json({ facts: [], replaces: [] });
  const knownList = Array.isArray(known) ? known.filter((k) => typeof k === "string").slice(0, 60).map((k) => k.slice(0, 200)) : [];
  const head = getHead("sprite");
  const res = await fetch(`${PROVIDERS[head.provider].baseUrl}/chat/completions`, {
    method: "POST",
    signal: withTimeout(req.signal, 20_000),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: head.model,
      reasoning_effort: "low",
      temperature: 0.1,
      max_completion_tokens: 500,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: `KNOWN FACTS:\n${knownList.map((k) => "- " + k).join("\n") || "(none)"}\n\nUSER'S LATEST MESSAGE:\n${text.slice(0, 2000)}` },
      ],
    }),
  }).catch(() => null);
  if (!res?.ok) return Response.json({ facts: [], replaces: [] });
  const j = await res.json().catch(() => ({}));
  try {
    const out = JSON.parse(j.choices?.[0]?.message?.content ?? "{}");
    const clean = (s: unknown) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, 160) : "");
    const secret = /\b(password|passcode|otp|pin|cvv|card number|account number|aadhaar|pan number|ssn)\b/i;
    const facts = (Array.isArray(out.facts) ? out.facts : []).map(clean).filter((f: string) => f && !secret.test(f)).slice(0, 5);
    const replaces = (Array.isArray(out.replaces) ? out.replaces : [])
      .map((r: { old?: unknown; new?: unknown }) => ({ old: clean(r?.old), new: clean(r?.new) }))
      .filter((r: { old: string; new: string }) => r.old && r.new && !secret.test(r.new))
      .slice(0, 5);
    return Response.json({ facts, replaces });
  } catch {
    return Response.json({ facts: [], replaces: [] });
  }
}
