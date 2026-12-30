"use client";

import { useHydra, uid, type Chat, type MemoryFact } from "./store";
import { forget } from "./merge";
import { toast } from "./toast";
import { guessKind, MAX_MEMORIES, relevantMemories } from "./memoryGraph";

// Only ask the AI to look for facts when a message talks about the user (saves free quota).
const PERSONAL =
  /\b(i am|i'm|im|my|mine|i (study|work|live|like|love|hate|prefer|want|need|have|use|got)|call me|remember|don't forget|note that|i've|i was|we are|our)\b|\b(mera|meri|mere|main|mujhe|yaad rakh)\b|(मेरा|मेरी|मैं|याद रख)/i;

const EXPLICIT = /^(please )?(remember|note|don't forget|yaad rakh(na|o)?)\b[:,]?\s*(that\s+)?(.+)$/i;

/** The memories one answer may see: none in a private chat, never another space's. */
export function memoriesFor(query: string, chat?: Pick<Chat, "private" | "space">): MemoryFact[] {
  const s = useHydra.getState().settings;
  if (s.memoryOn === false || chat?.private) return [];
  return relevantMemories(s.memories ?? [], query, chat ? chat.space : s.space);
}

function save(facts: MemoryFact[]) {
  useHydra.getState().setSettings({ memories: facts.slice(-MAX_MEMORIES) });
}

export function addMemory(text: string, extra: Partial<MemoryFact> = {}) {
  const t = text.replace(/\s+/g, " ").trim().slice(0, 160);
  if (!t) return;
  const list = useHydra.getState().settings.memories ?? [];
  if (list.some((m) => m.text.toLowerCase() === t.toLowerCase())) return;
  save([...list, { id: uid(), text: t, createdAt: Date.now(), kind: guessKind(t), space: useHydra.getState().settings.space, from: { label: "Added by you" }, ...extra }]);
}

export function updateMemory(id: string, patch: Partial<MemoryFact>) {
  save((useHydra.getState().settings.memories ?? []).map((m) => (m.id === id ? { ...m, ...patch, updatedAt: Date.now() } : m)));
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
export async function maybeRemember(text: string, chat?: Chat) {
  const s = useHydra.getState().settings;
  if (chat?.private) return; // nothing said in a private chat may outlive it
  if (s.memoryOn === false || !PERSONAL.test(text) || text.length > 2000) return;
  const from = { chatId: chat?.id, label: chat && chat.messages.length > 1 ? `Chat: ${chat.title.slice(0, 50)}` : `Chat: ${text.slice(0, 50)}` };
  const space = chat?.space;
  try {
    // Only this chat's own spaces: a fact from a walled-off space must not be sent or rewritten here.
    const known = relevantMemories(s.memories ?? [], text, space, 60).map((m) => m.text);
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
        list[i] = { ...list[i], text: r.new, updatedAt: Date.now(), from };
        learned.push(r.new);
      }
    }
    for (const f of j.facts ?? []) {
      if (list.some((m) => m.text.toLowerCase() === f.toLowerCase())) continue;
      list = [...list, { id: uid(), text: f, createdAt: Date.now(), kind: guessKind(f), space, from }];
      learned.push(f);
    }
    if (!learned.length) {
      // "remember that …" should always stick, even if the model skipped it
      const m = EXPLICIT.exec(text.trim());
      if (m?.[5]) {
        addMemory(m[5], { space, from });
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
