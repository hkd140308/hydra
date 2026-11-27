import { NextRequest } from "next/server";
import { isAiVoice } from "@/lib/voices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Premium AI voices via Groq's Orpheus text-to-speech model.
export async function POST(req: NextRequest) {
  const key = process.env.GROQ_API_KEY;
  if (!key) return Response.json({ error: "AI voices are not configured" }, { status: 503 });

  const { text, voice } = await req.json().catch(() => ({}));
  if (typeof text !== "string" || !text.trim()) return Response.json({ error: "No text" }, { status: 400 });
  const v = isAiVoice(voice) ? voice : "troy";

  const res = await fetch("https://api.groq.com/openai/v1/audio/speech", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: "canopylabs/orpheus-v1-english",
      voice: v,
      input: text.slice(0, 1200),
      response_format: "wav",
    }),
  });
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    return Response.json(
      { error: j?.error?.message ?? "Speech failed", code: j?.error?.code ?? null },
      { status: res.status },
    );
  }
  return new Response(res.body, { headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" } });
}
