import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 15 * 1024 * 1024;

// Speech-to-text with Groq Whisper. Works on every browser (incl. iPhone Safari),
// unlike the browser's built-in speech recognition.
export async function POST(req: NextRequest) {
  const key = process.env.GROQ_API_KEY;
  if (!key) return Response.json({ error: "Voice input is not configured" }, { status: 503 });

  const form = await req.formData();
  const file = form.get("audio");
  const lang = String(form.get("lang") ?? "");
  if (!(file instanceof Blob) || file.size === 0) return Response.json({ error: "No audio" }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "Recording too long" }, { status: 413 });

  const out = new FormData();
  out.append("file", file, "speech.webm");
  out.append("model", "whisper-large-v3-turbo");
  out.append("response_format", "json");
  if (lang === "hi") out.append("language", "hi");
  else if (lang === "en") out.append("language", "en");

  const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: out,
  });
  const j = await res.json().catch(() => ({}));
  // Very short or silent clips come back as 400 from the speech model: treat them as "heard nothing".
  if (res.status === 400) return Response.json({ text: "" });
  if (!res.ok) return Response.json({ error: j?.error?.message ?? "Transcription failed" }, { status: res.status });
  return Response.json({ text: (j.text ?? "").trim() });
}
