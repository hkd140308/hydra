"use client";

import { create } from "zustand";

export type OrbMode = "idle" | "listening" | "thinking" | "streaming" | "speaking";

interface Live {
  mode: OrbMode;
  /** 0..1 audio / activity level that makes the orb pulse */
  level: number;
  streamingChatId: string | null;
  speakingMsgId: string | null;
  setMode: (m: OrbMode) => void;
  setLevel: (n: number) => void;
  setStreaming: (id: string | null) => void;
  setSpeaking: (id: string | null) => void;
}

export const useLive = create<Live>((set) => ({
  mode: "idle",
  level: 0,
  streamingChatId: null,
  speakingMsgId: null,
  setMode: (mode) => set({ mode }),
  setLevel: (level) => set({ level }),
  setStreaming: (streamingChatId) => set({ streamingChatId }),
  setSpeaking: (speakingMsgId) => set({ speakingMsgId }),
}));
