// Pure rules for combining this device's data with an account's. Kept free of browser and
// network code so they can be tested directly: mistakes here leak or resurrect private data.
import type { MemoryFact, Settings } from "./store";

/** Same memory on two devices: keep the one edited last. */
const newestMemories = (a: MemoryFact[] = [], b: MemoryFact[] = [], gone: Set<string>) => {
  const m = new Map<string, MemoryFact>();
  for (const x of [...a, ...b]) {
    const cur = m.get(x.id);
    if (!gone.has(x.id) && (!cur || (x.updatedAt ?? x.createdAt) >= (cur.updatedAt ?? cur.createdAt))) m.set(x.id, x);
  }
  return [...m.values()];
};

const byId = <T extends { id: string }>(a: T[] = [], b: T[] = [], gone: Set<string>): T[] => {
  const m = new Map<string, T>();
  for (const x of [...a, ...b]) if (!gone.has(x.id)) m.set(x.id, x);
  return [...m.values()];
};

/** Ids of deleted memories/personas, remembered so another device can't bring them back. */
export const forget = (list: string[] | undefined, ids: string[]) => [...new Set([...(list ?? []), ...ids])].slice(-500);

export function mergeSettings(local: Settings, remote: Partial<Settings>): Settings {
  const out = { ...local, ...remote } as Settings;
  out.forgotten = forget(local.forgotten, remote.forgotten ?? []);
  const gone = new Set(out.forgotten);
  out.spaces = [...new Set([...(local.spaces ?? []), ...(remote.spaces ?? [])])];
  out.memories = newestMemories(remote.memories, local.memories, gone);
  out.customPersonas = byId(remote.customPersonas, local.customPersonas, gone);
  const a = local.progress,
    b = remote.progress;
  if (a && b) {
    const best = a.xp >= b.xp ? a : b;
    out.progress = { ...best, days: [...new Set([...a.days, ...b.days])].sort(), badges: { ...a.badges, ...b.badges } };
  } else out.progress = a ?? b;
  return out;
}

/** Remove everything personal from settings, keeping device preferences such as theme and sound. */
export function withoutPersonalData(s: Settings): Settings {
  const custom = (s.customPersonas ?? []).some((p) => p.id === s.personaId);
  return { ...s, memories: [], spaces: [], space: undefined, customPersonas: [], forgotten: [], progress: undefined, aiVoice: {}, ...(custom ? { personaId: "hydra" } : {}) };
}

/** What this device last saw on the server, so a missing item can be recognised as deleted elsewhere. */
export interface SyncRecord {
  uid: string;
  at: number;
  ids: string[];
}

/**
 * Was this local item deleted on another device? Yes if the server had it at our last sync,
 * no longer does, and it hasn't been changed here since.
 */
export function deletedElsewhere(item: { id: string; updatedAt: number }, uid: string, last: SyncRecord | null): boolean {
  return !!last && last.uid === uid && last.ids.includes(item.id) && item.updatedAt <= last.at;
}
