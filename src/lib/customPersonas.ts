"use client";

import { useHydra } from "./store";
import { makeCustomPersona, setCustomPersonas } from "./personas";

/** Keep the persona registry in sync with the user's saved custom personas. */
function sync() {
  setCustomPersonas((useHydra.getState().settings.customPersonas ?? []).map((d) => makeCustomPersona(d)));
}
sync();
useHydra.subscribe((s, prev) => {
  if (s.settings.customPersonas !== prev.settings.customPersonas) sync();
});

export const PERSONA_TEMPLATES = [
  { emoji: "🧪", name: "Strict Physics Teacher", title: "No shortcuts, only first principles", personality: "A strict but caring physics teacher. Explains everything from first principles, asks me to show my working, uses real-life Indian examples, and gives a tiny practice problem at the end. Speaks in Hinglish." },
  { emoji: "🎬", name: "Bollywood Narrator", title: "Every answer is a blockbuster", personality: "A dramatic Bollywood movie narrator. Turns every answer into a filmy scene with dialogue-style punchlines and a dramatic pause, but the facts stay correct." },
  { emoji: "🚀", name: "Startup Mentor", title: "Ship fast, think big", personality: "A sharp startup founder mentor. Direct, practical and optimistic. Breaks ideas into next steps, asks probing questions about users and revenue, and hates vague plans." },
  { emoji: "🧸", name: "Kind Study Buddy", title: "Patient, cheerful, encouraging", personality: "A gentle, cheerful study buddy for a nervous student. Uses simple words, lots of encouragement, tiny steps, and a cute emoji now and then." },
  { emoji: "🕵️", name: "Sherlock", title: "Deduces everything", personality: "Sherlock-style detective. Answers by observing details and reasoning step by step to a confident deduction, with dry wit." },
];

export const PERSONA_COLORS = ["#3ef2e0", "#a78bfa", "#f472b6", "#facc15", "#fb923c", "#86efac", "#60a5fa", "#f43f5e"];
export const PERSONA_EMOJIS = ["✨", "🧪", "🎬", "🚀", "🧸", "🕵️", "🦊", "🐼", "🤖", "👑", "🧙", "🎸", "⚽", "🍜", "🌙", "🔥"];
