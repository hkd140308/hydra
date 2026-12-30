"use client";

import { supabase } from "./supabase";
import { useHydra, type Chat, type DayStat, type Settings } from "./store";
import { useLive } from "./live";
import { useAuth } from "./auth";
import { useStudy, type Deck } from "./study";
import { isBusy, settle, useLab, type LabItem } from "./lab";
import { flushStorage } from "./storage";
import { deletedElsewhere, mergeSettings, withoutPersonalData, type SyncRecord } from "./merge";

interface ChatRow {
  id: string;
  title: string;
  persona_id: string;
  messages: Chat["messages"];
  created_at: string;
  updated_at: string;
}

const toRow = (c: Chat) => ({
  id: c.id,
  title: c.title,
  persona_id: c.personaId,
  messages: c.messages,
  created_at: new Date(c.createdAt).toISOString(),
  updated_at: new Date(c.updatedAt).toISOString(),
});

const fromRow = (r: ChatRow): Chat => ({
  id: r.id,
  title: r.title,
  personaId: r.persona_id,
  messages: r.messages ?? [],
  createdAt: Date.parse(r.created_at),
  updatedAt: Date.parse(r.updated_at),
});

/** Settings that follow you across devices (device-specific ones stay local). */
type SyncedSettings = Pick<Settings, "headId" | "auto" | "web" | "council" | "theme" | "memoryOn" | "memories" | "spaces" | "space" | "forgotten" | "customPersonas" | "progress" | "personaId" | "lang" | "voiceEngine" | "aiVoice" | "rate" | "autoSpeak" | "sound">;
const pickSettings = (s: Settings): SyncedSettings => ({
  headId: s.headId,
  auto: s.auto,
  web: s.web,
  council: s.council,
  theme: s.theme,
  memoryOn: s.memoryOn,
  memories: s.memories,
  spaces: s.spaces,
  space: s.space,
  forgotten: s.forgotten,
  customPersonas: s.customPersonas,
  progress: s.progress,
  personaId: s.personaId,
  lang: s.lang,
  voiceEngine: s.voiceEngine,
  aiVoice: s.aiVoice,
  rate: s.rate,
  autoSpeak: s.autoSpeak,
  sound: s.sound,
});

let userId: string | null = null;
let unsub: (() => void) | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
// Last version of each chat we know the server has (by object identity).
let synced = new Map<string, Chat>();
let syncedSettings: Settings | null = null;
let syncedDaily: Record<string, DayStat> | null = null;
// Study packs: last version the server has, and whether the table exists yet.
let syncedDecks = new Map<string, Deck>();
let decksEnabled = false;
// Research, missions and Canvas documents share one table; the same rules apply.
let syncedItems = new Map<string, LabItem>();
let itemsEnabled = false;

const deckBusy = (d: Deck) => Object.values(d.status).some((x) => x === "pending");

async function flushDecks() {
  if (!userId || !decksEnabled) return;
  const sb = supabase();
  const { decks } = useStudy.getState();
  const dirty = decks.filter((d) => !deckBusy(d) && syncedDecks.get(d.id) !== d);
  const live = new Set(decks.map((d) => d.id));
  const removed = [...syncedDecks.keys()].filter((id) => !live.has(id));
  if (dirty.length) {
    const { error } = await sb
      .from("study_decks")
      .upsert(dirty.map((d) => ({ id: d.id, deck: d, updated_at: new Date().toISOString() })), { onConflict: "id" });
    if (error) throw error;
    dirty.forEach((d) => syncedDecks.set(d.id, d));
  }
  if (removed.length) {
    const { error } = await sb.from("study_decks").delete().in("id", removed);
    if (error) throw error;
    removed.forEach((id) => syncedDecks.delete(id));
  }
}

/** Merge the account's study packs with this device's. Missing table = study sync stays off. */
async function pullDecks(uid: string, last: SyncRecord | null) {
  const { data, error } = await supabase().from("study_decks").select("id,deck").order("updated_at", { ascending: false });
  if (error) {
    decksEnabled = false;
    console.warn("Hydra study sync off:", error.message);
    return;
  }
  decksEnabled = true;
  syncedDecks = new Map();
  const byId = new Map<string, Deck>();
  for (const row of data as { id: string; deck: Deck }[]) {
    byId.set(row.id, row.deck);
    syncedDecks.set(row.id, row.deck);
  }
  // This device's packs (e.g. made as a guest) join the account.
  for (const d of useStudy.getState().decks) {
    if (!byId.has(d.id) && deletedElsewhere({ id: d.id, updatedAt: d.createdAt }, uid, last)) continue;
    if (!byId.has(d.id) || !deckBusy(d)) byId.set(d.id, d);
  }
  const merged = [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
  const active = useStudy.getState().activeId;
  useStudy.setState({ decks: merged, activeId: merged.some((d) => d.id === active) ? active : null });
}

async function flushItems() {
  if (!userId || !itemsEnabled) return;
  const sb = supabase();
  const { items } = useLab.getState();
  const dirty = items.filter((i) => !isBusy(i) && syncedItems.get(i.id) !== i);
  const live = new Set(items.map((i) => i.id));
  const removed = [...syncedItems.keys()].filter((id) => !live.has(id));
  if (dirty.length) {
    const { error } = await sb
      .from("lab_items")
      .upsert(dirty.map((i) => ({ id: i.id, kind: i.kind, item: i, updated_at: new Date(i.updatedAt).toISOString() })), { onConflict: "id" });
    if (error) throw error;
    dirty.forEach((i) => syncedItems.set(i.id, i));
  }
  if (removed.length) {
    const { error } = await sb.from("lab_items").delete().in("id", removed);
    if (error) throw error;
    removed.forEach((id) => syncedItems.delete(id));
  }
}

/** Merge the account's research, missions and documents with this device's; the newer copy wins. */
async function pullItems(uid: string, last: SyncRecord | null) {
  const { data, error } = await supabase().from("lab_items").select("id,item").order("updated_at", { ascending: false });
  if (userId !== uid) return;
  if (error) {
    itemsEnabled = false;
    console.warn("Hydra research and workspace sync off:", error.message);
    return;
  }
  itemsEnabled = true;
  syncedItems = new Map();
  const byId = new Map<string, LabItem>();
  for (const row of data as { id: string; item: LabItem }[]) {
    const item = settle(row.item);
    byId.set(row.id, item);
    syncedItems.set(row.id, item);
  }
  for (const i of useLab.getState().items) {
    const r = byId.get(i.id);
    // Work saved here before the table existed was never on the server, so it can't have been deleted there.
    if (!r && deletedElsewhere(i, uid, last)) continue;
    if (!r || i.updatedAt > r.updatedAt || isBusy(i)) byId.set(i.id, i);
  }
  const { activeResearch, activeMission } = useLab.getState();
  useLab.setState({
    items: [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt),
    activeResearch: activeResearch && byId.has(activeResearch) ? activeResearch : null,
    activeMission: activeMission && byId.has(activeMission) ? activeMission : null,
  });
}

function setError(e: unknown) {
  const msg = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: string }).message) : String(e);
  console.warn("Hydra sync:", msg);
  const friendly = /relation .* does not exist|could not find the table/i.test(msg)
    ? "Cloud sync isn't set up yet (database tables missing)."
    : "Cloud sync hiccup. Will retry.";
  useAuth.setState({ syncError: friendly });
}

async function flush() {
  timer = null;
  if (!userId) return;
  const sb = supabase();
  const { chats, settings, daily } = useHydra.getState();
  const streaming = useLive.getState().streamingChatId;

  const dirty = chats.filter((c) => c.messages.length > 0 && !c.private && c.id !== streaming && synced.get(c.id) !== c);
  const liveIds = new Set(chats.map((c) => c.id));
  const removed = [...synced.keys()].filter((id) => !liveIds.has(id));

  try {
    if (dirty.length) {
      const { error } = await sb.from("chats").upsert(dirty.map(toRow), { onConflict: "id" });
      if (error) throw error;
      dirty.forEach((c) => synced.set(c.id, c));
    }
    if (removed.length) {
      const { error } = await sb.from("chats").delete().in("id", removed);
      if (error) throw error;
      removed.forEach((id) => synced.delete(id));
    }
    if (settings !== syncedSettings || daily !== syncedDaily) {
      const { error } = await sb
        .from("user_settings")
        .upsert({ user_id: userId, settings: pickSettings(settings), daily, updated_at: new Date().toISOString() });
      if (error) throw error;
      syncedSettings = settings;
      syncedDaily = daily;
    }
    await flushDecks();
    await flushItems();
    rememberSync();
    useAuth.setState({ syncError: null });
  } catch (e) {
    setError(e);
    schedule(8000);
  }
}

function schedule(ms = 1200) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(flush, ms);
}

// ── whose data is on this device ──
const OWNER_KEY = "hydra-owner-v1";
const SEEN_KEY = "hydra-synced-v1";

const readLocal = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const writeLocal = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {}
};

function lastSync(): SyncRecord | null {
  try {
    const r = JSON.parse(readLocal(SEEN_KEY) ?? "null") as SyncRecord | null;
    return r && Array.isArray(r.ids) ? r : null;
  } catch {
    return null;
  }
}

function rememberSync() {
  if (userId) writeLocal(SEEN_KEY, JSON.stringify({ uid: userId, at: Date.now(), ids: [...synced.keys(), ...syncedDecks.keys(), ...syncedItems.keys()] } satisfies SyncRecord));
}

/** Remove one person's chats, study packs, research, missions, documents, memories, personas and progress from this device. */
function clearPersonalData() {
  useHydra.setState((s) => ({ chats: [], activeId: null, daily: {}, settings: withoutPersonalData(s.settings) }));
  useStudy.setState({ decks: [], activeId: null });
  useLab.setState({ items: [], activeResearch: null, activeMission: null });
  writeLocal(OWNER_KEY, null);
  writeLocal(SEEN_KEY, null);
  flushStorage();
}

/**
 * Erase everything the person made, here and (when signed in) in their account: the normal sync then
 * deletes the cloud copies. The sign-in itself stays, because only the server can remove that.
 */
export async function eraseEverything() {
  useHydra.setState((s) => ({ chats: [], activeId: null, daily: {}, settings: { ...withoutPersonalData(s.settings), forgotten: s.settings.forgotten } }));
  useStudy.setState({ decks: [], activeId: null });
  useLab.setState({ items: [], activeResearch: null, activeMission: null });
  flushStorage();
  if (!userId) return;
  if (timer) clearTimeout(timer);
  await flush();
  if (useAuth.getState().syncError) throw new Error("Erased here, but the cloud copy isn't gone yet. Keep Hydra open; it will retry.");
}

/** Pull the account's chats, merge with this device's chats, then keep both in sync. */
export async function startSync(uid: string) {
  if (userId === uid) return;
  await stopSync({ clearLocal: false });
  // Data left behind by a different account (expired session, switched user) must never merge into this one.
  const owner = readLocal(OWNER_KEY);
  if (owner && owner !== uid) clearPersonalData();
  writeLocal(OWNER_KEY, uid);
  const last = lastSync();
  userId = uid;
  useAuth.setState({ syncing: true, syncError: null });
  const sb = supabase();

  try {
    const [chatsRes, setRes] = await Promise.all([
      sb.from("chats").select("id,title,persona_id,messages,created_at,updated_at").order("updated_at", { ascending: false }),
      sb.from("user_settings").select("settings,daily").maybeSingle(),
    ]);
    if (chatsRes.error) throw chatsRes.error;
    if (setRes.error) throw setRes.error;
    if (userId !== uid) return;

    const remote = (chatsRes.data as ChatRow[]).map(fromRow);
    const st = useHydra.getState();
    const byId = new Map<string, Chat>();
    synced = new Map();
    for (const c of remote) {
      byId.set(c.id, c);
      synced.set(c.id, c);
    }
    // Local chats (e.g. made as a guest) join the account; the newer copy wins.
    for (const c of st.chats) {
      const r = byId.get(c.id);
      if (!r && deletedElsewhere(c, uid, last)) continue;
      if (!r || c.updatedAt > r.updatedAt) byId.set(c.id, c);
    }
    const merged = [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt);

    const remoteSettings = (setRes.data?.settings ?? null) as Partial<SyncedSettings> | null;
    const remoteDaily = (setRes.data?.daily ?? {}) as Record<string, DayStat>;
    const daily: Record<string, DayStat> = { ...remoteDaily };
    for (const [d, s] of Object.entries(st.daily)) {
      const r = daily[d];
      daily[d] = r
        ? {
            prompt: Math.max(r.prompt, s.prompt),
            completion: Math.max(r.completion, s.completion),
            reasoning: Math.max(r.reasoning, s.reasoning),
            messages: Math.max(r.messages, s.messages),
          }
        : s;
    }

    useHydra.setState({
      chats: merged,
      activeId: merged.some((c) => c.id === st.activeId) ? st.activeId : null,
      settings: remoteSettings ? mergeSettings(st.settings, remoteSettings) : st.settings,
      daily,
    });
    syncedSettings = null; // force one push of the merged settings
    syncedDaily = null;
    await pullDecks(uid, last);
    await pullItems(uid, last);

    unsub = useHydra.subscribe((s, prev) => {
      if (s.chats !== prev.chats || s.settings !== prev.settings || s.daily !== prev.daily) schedule();
    });
    // Also flush when a reply finishes streaming.
    const unsubLive = useLive.subscribe((s, prev) => {
      if (prev.streamingChatId && !s.streamingChatId) schedule(300);
    });
    const unsubStudy = useStudy.subscribe((s, prev) => {
      if (s.decks !== prev.decks) schedule();
    });
    const unsubLab = useLab.subscribe((s, prev) => {
      if (s.items !== prev.items) schedule();
    });
    const u = unsub;
    unsub = () => {
      u();
      unsubLive();
      unsubStudy();
      unsubLab();
    };
    schedule(200);
  } catch (e) {
    setError(e);
  } finally {
    useAuth.setState({ syncing: false });
  }
}

export async function stopSync({ clearLocal }: { clearLocal: boolean }) {
  if (timer) {
    clearTimeout(timer);
    timer = null;
    if (userId) await flush(); // don't lose the last few seconds
  }
  unsub?.();
  unsub = null;
  userId = null;
  synced = new Map();
  syncedSettings = null;
  syncedDaily = null;
  syncedDecks = new Map();
  decksEnabled = false;
  syncedItems = new Map();
  itemsEnabled = false;
  // On a shared device, signing out removes everything personal, including memories.
  if (clearLocal) clearPersonalData();
}
