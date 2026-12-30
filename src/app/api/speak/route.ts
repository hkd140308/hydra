import { NextRequest } from "next/server";
import { guard, logProvider, publicError, readJson, withTimeout } from "@/lib/guard";
import { PROVIDERS } from "@/lib/models";
import { isAiVoice } from "@/lib/voices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Premium AI voices via Groq's Orpheus text-to-speech model.
export async function POST(req: NextRequest) {
  const refused = guard(req, "speak", 100_000);
  if (refused) return refused;
  const key = process.env.GROQ_API_KEY;
  if (!key) return Response.json({ error: "AI voices are not configured" }, { status: 503 });

  const body = await readJson<{ text?: unknown; voice?: unknown }>(req, 100_000);
  if (body instanceof Response) return body;
  const { text, voice } = body;
  if (typeof text !== "string" || !text.trim()) return Response.json({ error: "No text" }, { status: 400 });
  const v = typeof voice === "string" && isAiVoice(voice) ? voice : "troy";

  const res = await fetch(`${PROVIDERS.groq.baseUrl}/audio/speech`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: "canopylabs/orpheus-v1-english",
      voice: v,
      input: text.slice(0, 1200),
      response_format: "wav",
    }),
    signal: withTimeout(req.signal, 30_000),
  }).catch(() => null);
  if (!res) return Response.json({ error: publicError(0) }, { status: 502 });
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    logProvider("speak", res.status, String(j?.error?.message ?? ""));
    return Response.json({ error: publicError(res.status) }, { status: res.status });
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
