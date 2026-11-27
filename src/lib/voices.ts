// Premium AI voices (Groq Orpheus) available to Hydra's personas.
export const AI_VOICES = [
  { id: "troy", label: "Troy", vibe: "Deep & heroic" },
  { id: "austin", label: "Austin", vibe: "Chill & friendly" },
  { id: "daniel", label: "Daniel", vibe: "Calm narrator" },
  { id: "autumn", label: "Autumn", vibe: "Warm & bright" },
  { id: "diana", label: "Diana", vibe: "Soft & soothing" },
  { id: "hannah", label: "Hannah", vibe: "Playful & witty" },
] as const;

export type AiVoiceId = (typeof AI_VOICES)[number]["id"];

export function isAiVoice(v: unknown): v is AiVoiceId {
  return AI_VOICES.some((x) => x.id === v);
}
