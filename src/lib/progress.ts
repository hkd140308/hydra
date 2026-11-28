"use client";

import { useHydra, today, type Progress } from "./store";
import { toast } from "./toast";
import { sfx } from "./sfx";
import { reactCreature } from "./live";

export interface Badge {
  id: string;
  icon: string;
  name: string;
  desc: string;
  test: (p: Progress) => boolean;
}

const EMPTY: Progress = { xp: 0, days: [], badges: {}, stats: { packs: 0, quizzes: 0, perfect: 0, mastered: 0, correct: 0 } };

export function streak(days: string[]): number {
  const set = new Set(days);
  const d = new Date();
  // today not studied yet: the streak is still alive from yesterday
  if (!set.has(d.toISOString().slice(0, 10))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(d.toISOString().slice(0, 10))) {
    n += 1;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export const BADGES: Badge[] = [
  { id: "first-pack", icon: "📚", name: "First Dive", desc: "Create your first study pack", test: (p) => p.stats.packs >= 1 },
  { id: "pack-5", icon: "🗂️", name: "Collector", desc: "Create 5 study packs", test: (p) => p.stats.packs >= 5 },
  { id: "first-quiz", icon: "🎯", name: "Quiz Rookie", desc: "Finish a quiz", test: (p) => p.stats.quizzes >= 1 },
  { id: "perfect", icon: "💯", name: "Flawless", desc: "Score 100% on a quiz", test: (p) => p.stats.perfect >= 1 },
  { id: "correct-50", icon: "🧠", name: "Big Brain", desc: "Answer 50 questions right", test: (p) => p.stats.correct >= 50 },
  { id: "mastered-25", icon: "🃏", name: "Card Shark", desc: "Master 25 flashcards", test: (p) => p.stats.mastered >= 25 },
  { id: "streak-3", icon: "🔥", name: "On Fire", desc: "3-day study streak", test: (p) => streak(p.days) >= 3 },
  { id: "streak-7", icon: "⚡", name: "Unstoppable", desc: "7-day study streak", test: (p) => streak(p.days) >= 7 },
  { id: "xp-500", icon: "🐉", name: "Dragon Scholar", desc: "Earn 500 XP", test: (p) => p.xp >= 500 },
  { id: "xp-2000", icon: "👑", name: "Hydra Master", desc: "Earn 2000 XP", test: (p) => p.xp >= 2000 },
];

const LEVELS = [0, 100, 250, 500, 900, 1400, 2000, 2800, 3800, 5000];
const RANKS = ["Hatchling", "Swimmer", "Diver", "Explorer", "Navigator", "Seer", "Scholar", "Sage", "Leviathan", "Hydra Lord"];

export function levelOf(xp: number) {
  let lvl = 0;
  while (lvl < LEVELS.length - 1 && xp >= LEVELS[lvl + 1]) lvl += 1;
  const from = LEVELS[lvl];
  const to = LEVELS[lvl + 1] ?? from + 1500;
  return { level: lvl + 1, rank: RANKS[lvl] ?? "Hydra Lord", from, to, pct: Math.min(1, (xp - from) / (to - from)) };
}

export type StudyEvent =
  | { type: "pack" }
  | { type: "correct" }
  | { type: "quiz"; pct: number }
  | { type: "mastered" };

const XP: Record<StudyEvent["type"], number> = { pack: 20, correct: 10, quiz: 30, mastered: 5 };

/** Record a study action: XP, streak day, stats and any new badges. */
export function earn(ev: StudyEvent) {
  const st = useHydra.getState();
  const p: Progress = structuredClone(st.settings.progress ?? EMPTY);
  const before = levelOf(p.xp).level;
  let gained = XP[ev.type];
  if (ev.type === "quiz") gained += ev.pct === 100 ? 50 : Math.round(ev.pct / 5);
  const d = today();
  const newDay = !p.days.includes(d);
  if (newDay) {
    p.days = [...p.days, d].slice(-400);
    gained += 15; // daily bonus
  }
  p.xp += gained;
  if (ev.type === "pack") p.stats.packs += 1;
  if (ev.type === "correct") p.stats.correct += 1;
  if (ev.type === "mastered") p.stats.mastered += 1;
  if (ev.type === "quiz") {
    p.stats.quizzes += 1;
    if (ev.pct === 100) p.stats.perfect += 1;
  }
  const unlocked = BADGES.filter((b) => !p.badges[b.id] && b.test(p));
  for (const b of unlocked) p.badges[b.id] = Date.now();
  st.setSettings({ progress: p });

  // small actions get a quiet XP toast; bigger moments get celebrations
  if (ev.type !== "correct" && ev.type !== "mastered") toast({ icon: "⭐", title: `+${gained} XP`, body: newDay ? `Day ${streak(p.days)} of your streak 🔥` : undefined, kind: "xp" }, 2600);
  else if (newDay) toast({ icon: "🔥", title: `Streak: ${streak(p.days)} day${streak(p.days) > 1 ? "s" : ""}`, body: `+${gained} XP (daily bonus)`, kind: "xp" }, 2600);
  const after = levelOf(p.xp);
  if (after.level > before) {
    toast({ icon: "🆙", title: `Level ${after.level}: ${after.rank}!`, body: "Hydra is proud of you", kind: "badge" }, 4200);
    reactCreature("happy");
  }
  unlocked.forEach((b, i) =>
    setTimeout(() => {
      toast({ icon: b.icon, title: `Badge unlocked: ${b.name}`, body: b.desc, kind: "badge" }, 4500);
      sfx("done");
      reactCreature("happy");
    }, 400 + i * 900),
  );
}

export function useProgress(): Progress {
  return useHydra((s) => s.settings.progress) ?? EMPTY;
}
