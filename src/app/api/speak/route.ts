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
  // Groq streams WAV with placeholder sizes in the header; Safari/iOS refuse that,
  // so buffer the (small) clip and write the real sizes in.
  const wav = new Uint8Array(await res.arrayBuffer());
  fixWavHeader(wav);
  return new Response(wav, { headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" } });
}

function fixWavHeader(b: Uint8Array) {
  if (b.length < 44 || String.fromCharCode(...b.subarray(0, 4)) !== "RIFF") return;
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  view.setUint32(4, b.length - 8, true);
  for (let i = 12; i + 8 <= b.length; ) {
    const id = String.fromCharCode(...b.subarray(i, i + 4));
    if (id === "data") {
      view.setUint32(i + 4, b.length - (i + 8), true);
      return;
    }
    i += 8 + view.getUint32(i + 4, true);
  }
}
