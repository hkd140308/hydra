// Pure rules for the Memory Graph: what kind of thing a memory is, which ones an answer may see,
// and how they link up. No browser or network code.
import type { MemoryFact, MemoryKind } from "./store";

export const GENERAL = "General";
export const MAX_MEMORIES = 200;
/** Most memories shown to a head for one answer. */
export const MAX_SHOWN = 20;

export const KINDS: { id: MemoryKind; label: string; color: string }[] = [
  { id: "person", label: "People", color: "#a78bfa" },
  { id: "project", label: "Projects", color: "#60a5fa" },
  { id: "deadline", label: "Deadlines", color: "#fb923c" },
  { id: "preference", label: "Preferences", color: "#3ef2e0" },
  { id: "fact", label: "Facts", color: "#94a3b8" },
];

export function guessKind(text: string): MemoryKind {
  const t = text.toLowerCase();
  if (/\b(exam|deadline|due|submission|submit|interview|appointment|test on|viva)\b/.test(t)) return "deadline";
  if (/\b(prefers?|likes?|loves?|hates?|dislikes?|favou?rite|wants? answers|enjoys?)\b/.test(t)) return "preference";
  if (/\b(project|building|builds|startup|thesis|app called|working on)\b/.test(t)) return "project";
  if (/\b(name is|named|called|friend|brother|sister|mother|father|teacher|professor|boss|wife|husband|partner)\b/.test(t)) return "person";
  return "fact";
}

export const kindOf = (m: MemoryFact): MemoryKind => m.kind ?? guessKind(m.text);
export const spaceOf = (m: MemoryFact) => m.space || GENERAL;

export function spacesOf(list: MemoryFact[], extra: string[] = []): string[] {
  return [GENERAL, ...[...new Set([...extra, ...list.map(spaceOf)])].filter((s) => s !== GENERAL).sort()];
}

const STOP = new Set("user users have has that this with from their they about into your what when where which would could should will been were does like likes wants want named called".split(" "));
export const keywords = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => (w.length > 3 || /^\p{L}{3}$/u.test(w)) && !STOP.has(w)),
  );

/**
 * Choose what an answer may see. Other spaces are never included: that is the wall.
 * Pinned items always go, then the closest matches, then the most recent.
 */
export function relevantMemories(list: MemoryFact[], query: string, space = GENERAL, max = MAX_SHOWN): MemoryFact[] {
  const open = list.filter((m) => spaceOf(m) === GENERAL || spaceOf(m) === space);
  if (open.length <= max) return open;
  const q = keywords(query);
  const score = (m: MemoryFact) =>
    (m.pinned ? 1000 : 0) + [...keywords(m.text)].filter((w) => q.has(w)).length * 10 + (kindOf(m) === "preference" ? 3 : 0);
  return [...open].sort((a, b) => score(b) - score(a) || b.createdAt - a.createdAt).slice(0, max);
}

export interface MemoryLink {
  a: string;
  b: string;
  why: string;
}

/** Two memories are linked when they share a distinctive word. Words most items share say nothing. */
export function memoryLinks(list: MemoryFact[]): MemoryLink[] {
  const by = new Map<string, string[]>();
  for (const m of list) for (const w of keywords(m.text)) by.set(w, [...(by.get(w) ?? []), m.id]);
  const out = new Map<string, MemoryLink>();
  const limit = Math.max(3, Math.ceil(list.length / 4));
  for (const [w, ids] of by) {
    if (ids.length < 2 || ids.length > limit) continue;
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const key = `${ids[i]}|${ids[j]}`;
        const cur = out.get(key);
        out.set(key, { a: ids[i], b: ids[j], why: cur ? `${cur.why}, ${w}` : w });
      }
  }
  return [...out.values()];
}

/** Settle the graph with a small force simulation. Same input always gives the same picture. */
export function layoutGraph(list: MemoryFact[], links: MemoryLink[], w: number, h: number): Map<string, { x: number; y: number }> {
  const n = list.length;
  const pos = list.map((_, i) => {
    const a = i * 2.39996; // golden angle: evenly spread start
    const r = Math.sqrt((i + 0.5) / Math.max(1, n));
    return { x: w / 2 + Math.cos(a) * r * w * 0.42, y: h / 2 + Math.sin(a) * r * h * 0.42 };
  });
  const at = new Map(list.map((m, i) => [m.id, i]));
  const ideal = Math.sqrt((w * h) / Math.max(1, n)) * 0.75;
  for (let step = 0; step < 120; step++) {
    const cool = 1 - step / 120;
    const f = pos.map((p) => ({ x: (w / 2 - p.x) * 0.02, y: (h / 2 - p.y) * 0.02 }));
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const dx = pos[i].x - pos[j].x || 0.01,
          dy = pos[i].y - pos[j].y || 0.01;
        const d = Math.hypot(dx, dy);
        const push = (ideal * ideal) / d / d;
        f[i].x += (dx / d) * push * 6;
        f[i].y += (dy / d) * push * 6;
        f[j].x -= (dx / d) * push * 6;
        f[j].y -= (dy / d) * push * 6;
      }
    for (const l of links) {
      const i = at.get(l.a)!,
        j = at.get(l.b)!;
      const dx = pos[j].x - pos[i].x,
        dy = pos[j].y - pos[i].y;
      f[i].x += dx * 0.03;
      f[i].y += dy * 0.03;
      f[j].x -= dx * 0.03;
      f[j].y -= dy * 0.03;
    }
    pos.forEach((p, i) => {
      const m = Math.hypot(f[i].x, f[i].y) || 1;
      const s = Math.min(m, 24 * cool + 0.5) / m;
      p.x = Math.min(w - 24, Math.max(24, p.x + f[i].x * s));
      p.y = Math.min(h - 24, Math.max(24, p.y + f[i].y * s));
    });
  }
  // Use the space there is: stretch the settled shape to the edges, or centre a single memory.
  const fit = (key: "x" | "y", size: number) => {
    const lo = Math.min(...pos.map((p) => p[key])),
      hi = Math.max(...pos.map((p) => p[key]));
    for (const p of pos) p[key] = hi - lo < 1 ? size / 2 : 24 + ((p[key] - lo) / (hi - lo)) * (size - 48);
  };
  fit("x", w);
  fit("y", h);
  return new Map(list.map((m, i) => [m.id, pos[i]]));
}
