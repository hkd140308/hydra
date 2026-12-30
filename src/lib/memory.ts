"use client";

import { useHydra, uid, type MemoryFact } from "./store";
import { forget } from "./merge";
import { toast } from "./toast";

// Only ask the AI to look for facts when a message talks about the user (saves free quota).
const PERSONAL =
  /\b(i am|i'm|im|my|mine|i (study|work|live|like|love|hate|prefer|want|need|have|use|got)|call me|remember|don't forget|note that|i've|i was|we are|our)\b|\b(mera|meri|mere|main|mujhe|yaad rakh)\b|(मेरा|मेरी|मैं|याद रख)/i;

const EXPLICIT = /^(please )?(remember|note|don't forget|yaad rakh(na|o)?)\b[:,]?\s*(that\s+)?(.+)$/i;

export function memoryFacts(): string[] {
  const s = useHydra.getState().settings;
  if (s.memoryOn === false) return [];
  return (s.memories ?? []).map((m) => m.text);
}

function save(facts: MemoryFact[]) {
  useHydra.getState().setSettings({ memories: facts.slice(-60) });
}

export function addMemory(text: string) {
  const t = text.replace(/\s+/g, " ").trim().slice(0, 160);
  if (!t) return;
  const list = useHydra.getState().settings.memories ?? [];
  if (list.some((m) => m.text.toLowerCase() === t.toLowerCase())) return;
  save([...list, { id: uid(), text: t, createdAt: Date.now() }]);
}

export function removeMemory(id: string) {
  const s = useHydra.getState().settings;
  useHydra.getState().setSettings({ memories: (s.memories ?? []).filter((m) => m.id !== id), forgotten: forget(s.forgotten, [id]) });
}

export function forgetAllMemories() {
  const s = useHydra.getState().settings;
  useHydra.getState().setSettings({ memories: [], forgotten: forget(s.forgotten, (s.memories ?? []).map((m) => m.id)) });
}

/** After a user message: maybe learn something about them. Fire-and-forget. */
export async function maybeRemember(text: string) {
  const s = useHydra.getState().settings;
  if (s.memoryOn === false || !PERSONAL.test(text) || text.length > 2000) return;
  try {
    const known = (s.memories ?? []).map((m) => m.text);
    const res = await fetch("/api/memory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, known }),
    });
    const j = (await res.json()) as { facts: string[]; replaces: { old: string; new: string }[] };
    let list = [...(useHydra.getState().settings.memories ?? [])];
    const learned: string[] = [];
    for (const r of j.replaces ?? []) {
      const i = list.findIndex((m) => m.text === r.old);
      if (i >= 0) {
        list[i] = { ...list[i], text: r.new };
        learned.push(r.new);
      }
    }
    for (const f of j.facts ?? []) {
      if (list.some((m) => m.text.toLowerCase() === f.toLowerCase())) continue;
      list = [...list, { id: uid(), text: f, createdAt: Date.now() }];
      learned.push(f);
    }
    if (!learned.length) {
      // "remember that …" should always stick, even if the model skipped it
      const m = EXPLICIT.exec(text.trim());
      if (m?.[5]) {
        addMemory(m[5]);
        toast({ icon: "🧠", title: "Remembered", body: m[5].slice(0, 90), kind: "memory" });
      }
      return;
    }
    save(list);
    toast({ icon: "🧠", title: learned.length > 1 ? `Remembered ${learned.length} things` : "Remembered", body: learned.join(" · ").slice(0, 120), kind: "memory" });
  } catch {
    /* memory is best-effort */
  }
}
