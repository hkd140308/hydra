// Hydra's "heads": every model Hydra can think with.
// Providers all speak the OpenAI-compatible chat API, so adding one is a config change.

export type ProviderId = "groq" | "openrouter" | "gemini";

export interface Provider {
  id: ProviderId;
  label: string;
  baseUrl: string;
  envKey: string;
}

export const PROVIDERS: Record<ProviderId, Provider> = {
  groq: {
    id: "groq",
    label: "Groq",
    // GROQ_BASE_URL lets tests point at a local mock.
    baseUrl: process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1",
    envKey: "GROQ_API_KEY",
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    envKey: "OPENROUTER_API_KEY",
  },
  gemini: {
    id: "gemini",
    label: "Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    envKey: "GEMINI_API_KEY",
  },
};

export interface Head {
  id: string; // Hydra's internal id
  name: string; // the head's mythic name
  tagline: string;
  provider: ProviderId;
  model: string; // provider model id
  context: number; // context window in tokens
  reasoning: boolean; // streams separate "thinking"
  web: boolean; // can use live web search
  color: string; // this head's own colour, used for nothing else
  /** USD per 1M tokens if this model were paid, used for the "would cost" readout */
  price: { input: number; output: number };
}

export const HEADS: Head[] = [
  {
    id: "leviathan",
    name: "Leviathan",
    tagline: "Deep thinker · gpt-oss 120B",
    provider: "groq",
    model: "openai/gpt-oss-120b",
    context: 131072,
    reasoning: true,
    web: true,
    color: "#2f86d6",
    price: { input: 0.15, output: 0.6 },
  },
  {
    id: "viper",
    name: "Viper",
    tagline: "Lightning fast · Qwen 3.8 27B",
    provider: "groq",
    model: "qwen/qwen3.8-27b",
    context: 131072,
    reasoning: false,
    web: false,
    color: "#5a9f3c",
    price: { input: 0.29, output: 0.59 },
  },
  {
    id: "sprite",
    name: "Sprite",
    tagline: "Quick & light · gpt-oss 20B",
    provider: "groq",
    model: "openai/gpt-oss-20b",
    context: 131072,
    reasoning: true,
    web: true,
    color: "#e46a3a",
    price: { input: 0.075, output: 0.3 },
  },
];

export const DEFAULT_HEAD = "leviathan";

export function getHead(id: string): Head {
  return HEADS.find((h) => h.id === id) ?? HEADS[0];
}

/** Order to try heads in when one is rate-limited or down. The chosen head always goes
 *  first; with web search on, stand-ins that can browse come before those that can't. */
export function fallbackChain(id: string, web = false): Head[] {
  const first = getHead(id);
  const rest = HEADS.filter((h) => h.id !== first.id);
  return web ? [first, ...rest.filter((h) => h.web), ...rest.filter((h) => !h.web)] : [first, ...rest];
}
