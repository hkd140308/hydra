"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { batchedStorage } from "./storage";
import { DEFAULT_HEAD } from "./models";
import type { Language } from "./personas";

export interface Usage {
  prompt: number;
  completion: number;
  reasoning: number;
  completionTime: number | null; // seconds spent generating (from provider)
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

/** A web step Hydra took while answering (search query + results, or a page it opened). */
export interface ToolStep {
  index: number;
  kind: "search" | "open" | "find";
  query?: string;
  results: { title: string; url: string }[];
}

export type CouncilHeadStatus = "waiting" | "thinking" | "answering" | "done" | "error";

export interface CouncilHead {
  status: CouncilHeadStatus;
  content: string;
  startedAt: number;
  ms?: number;
  rank?: number;
  usage?: Usage | null;
  error?: string;
}

export interface Council {
  heads: Record<string, CouncilHead>;
  phase: "debating" | "judging" | "done";
  /** convened automatically by Council: Auto */
  auto?: boolean;
  /** the user tapped "Ask all three heads" under a normal answer, which stays above this one */
  asked?: boolean;
  /** where the heads differ, worked out on request */
  map?: { agree: string[]; disagree: { topic: string; positions: { head: string; says: string }[] }[]; by: string };
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  reasoning?: string;
  headId?: string;
  usage?: Usage;
  error?: string;
  createdAt: number;
  /** web search steps (sources) used for this answer */
  tools?: ToolStep[];
  /** older messages that no longer fit and were not sent with this question */
  dropped?: number;
  /** true while Hydra is searching the web */
  searching?: boolean;
  /** Council Mode: each head's answer + the judge's verdict in `content` */
  council?: Council;
  /** memories shown to the head for this answer */
  memories?: { id: string; text: string }[];
}

export interface Chat {
  id: string;
  title: string;
  personaId: string;
  createdAt: number;
  updatedAt: number;
  messages: Message[];
  /** never saved, synced, or used for memory */
  private?: boolean;
  /** which memory space this chat may use besides General */
  space?: string;
}

export interface DayStat {
  prompt: number;
  completion: number;
  reasoning: number;
  messages: number;
}

export type MemoryKind = "person" | "project" | "deadline" | "preference" | "fact";

export interface MemoryFact {
  id: string;
  text: string;
  createdAt: number;
  /** set when edited; the newer copy wins when devices disagree */
  updatedAt?: number;
  /** missing on older memories: worked out from the text */
  kind?: MemoryKind;
  /** missing = "General" */
  space?: string;
  pinned?: boolean;
  /** where it came from */
  from?: { chatId?: string; label: string };
}

export interface CustomPersonaDef {
  id: string;
  name: string;
  emoji: string;
  title: string;
  personality: string;
  color: string;
  voice: string;
}

export interface Progress {
  xp: number;
  /** YYYY-MM-DD dates with study activity */
  days: string[];
  badges: Record<string, number>; // badge id -> unlocked at
  stats: { packs: number; quizzes: number; perfect: number; mastered: number; correct: number };
}

export type VoiceEngine = "ai" | "device";
export type CouncilSetting = "auto" | "on" | "off";

/** Normalise the stored council setting (older saves used true/false; missing = auto). */
export function councilSetting(v: unknown): CouncilSetting {
  if (v === true || v === "on") return "on";
  if (v === false || v === "off") return v === false ? "auto" : "off";
  return "auto";
}

export interface Settings {
  headId: string;
  auto: boolean;
  /** live web search (undefined = on) */
  web?: boolean;
  /** Council Mode: "auto" (Hydra decides), "on" (always), "off". Older saves may hold true/false. */
  council?: CouncilSetting | boolean;
  personaId: string;
  lang: Language;
  voiceEngine: VoiceEngine;
  aiVoice: Record<string, string>; // persona id -> AI voice id
  deviceVoice: string | null; // SpeechSynthesisVoice.voiceURI
  autoSpeak: boolean;
  rate: number;
  sound: boolean;
  /** long-term memory about the user */
  memoryOn?: boolean;
  memories?: MemoryFact[];
  /** ids of deleted memories and personas (stops other devices restoring them) */
  forgotten?: string[];
  /** memory spaces the user made, and the one new chats use */
  spaces?: string[];
  space?: string;
  /** user-made personas */
  customPersonas?: CustomPersonaDef[];
  /** study XP, streak and badges */
  progress?: Progress;
  /** colour skin */
  theme?: "abyss" | "neon" | "gold" | "crimson";
  /** night (missing = night), day, or follow the device */
  mode?: "night" | "day" | "auto";
  /** first-visit questions answered */
  onboarded?: boolean;
  /** a soft sound on every button tap (undefined = on) */
  tapSounds?: boolean;
  /** the usage panel beside the chat on wide screens */
  usagePanel?: boolean;
  introSeen: boolean;
  /** first-visit guided tour finished (device-only) */
  tourSeen?: boolean;
}

interface State {
  chats: Chat[];
  activeId: string | null;
  settings: Settings;
  limits: Limits | null;
  daily: Record<string, DayStat>;

  newChat: (opts?: { private?: boolean }) => string;
  setActive: (id: string | null) => void;
  deleteChat: (id: string) => void;
  renameChat: (id: string, title: string) => void;
  addMessage: (chatId: string, m: Message) => void;
  patchMessage: (chatId: string, msgId: string, patch: Partial<Message> | ((m: Message) => Partial<Message>)) => void;
  truncateAfter: (chatId: string, msgId: string) => void;
  setSettings: (patch: Partial<Settings>) => void;
  setLimits: (l: Limits) => void;
  recordUsage: (u: Usage) => void;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/** YYYY-MM-DD in the visitor's own timezone (UTC would end an Indian student's day at 5:30 am). */
export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const today = () => dayKey(new Date());

export const useHydra = create<State>()(
  persist(
    (set, get) => ({
      chats: [],
      activeId: null,
      settings: {
        headId: DEFAULT_HEAD,
        auto: true,
        web: true,
        council: "auto",
        personaId: "hydra",
        lang: "en",
        voiceEngine: "ai",
        aiVoice: {},
        deviceVoice: null,
        autoSpeak: false,
        rate: 1,
        sound: true,
        introSeen: false,
      },
      limits: null,
      daily: {},

      newChat: (opts) => {
        const id = uid();
        const now = Date.now();
        set((s) => ({
          chats: [
            { id, title: "New conversation", personaId: s.settings.personaId, createdAt: now, updatedAt: now, messages: [], space: s.settings.space, ...(opts?.private ? { private: true } : {}) },
            ...s.chats,
          ],
          activeId: id,
        }));
        return id;
      },
      setActive: (id) => set({ activeId: id }),
      deleteChat: (id) =>
        set((s) => ({ chats: s.chats.filter((c) => c.id !== id), activeId: s.activeId === id ? null : s.activeId })),
      renameChat: (id, title) => set((s) => ({ chats: s.chats.map((c) => (c.id === id ? { ...c, title } : c)) })),
      addMessage: (chatId, m) =>
        set((s) => ({
          chats: s.chats.map((c) => {
            if (c.id !== chatId) return c;
            const first = c.messages.length === 0 && m.role === "user";
            return {
              ...c,
              title: first ? m.content.replace(/\s+/g, " ").slice(0, 60) : c.title,
              updatedAt: Date.now(),
              messages: [...c.messages, m],
            };
          }),
        })),
      patchMessage: (chatId, msgId, patch) =>
        set((s) => ({
          chats: s.chats.map((c) =>
            c.id !== chatId
              ? c
              : {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id !== msgId ? m : { ...m, ...(typeof patch === "function" ? patch(m) : patch) },
                  ),
                },
          ),
        })),
      truncateAfter: (chatId, msgId) =>
        set((s) => ({
          chats: s.chats.map((c) => {
            if (c.id !== chatId) return c;
            const i = c.messages.findIndex((m) => m.id === msgId);
            return i < 0 ? c : { ...c, messages: c.messages.slice(0, i + 1) };
          }),
        })),
      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      setLimits: (l) => set({ limits: l }),
      recordUsage: (u) => {
        const d = today();
        const prev = get().daily[d] ?? { prompt: 0, completion: 0, reasoning: 0, messages: 0 };
        set((s) => ({
          daily: {
            ...s.daily,
            [d]: {
              prompt: prev.prompt + u.prompt,
              completion: prev.completion + u.completion,
              reasoning: prev.reasoning + u.reasoning,
              messages: prev.messages + 1,
            },
          },
        }));
      },
    }),
    {
      name: "hydra-store-v1",
      storage: batchedStorage(),
      partialize: (s) => ({ chats: s.chats.some((c) => c.private) ? s.chats.filter((c) => !c.private) : s.chats, activeId: s.activeId, settings: s.settings, daily: s.daily }),
    },
  ),
);

export function useActiveChat(): Chat | null {
  return useHydra((s) => s.chats.find((c) => c.id === s.activeId) ?? null);
}
