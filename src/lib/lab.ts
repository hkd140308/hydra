"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { batchedStorage } from "./storage";
import { uid, useHydra, type Usage } from "./store";
import type { Claim } from "./evidence";

export type RunStatus = "planning" | "review" | "running" | "waiting" | "paused" | "done" | "error";

interface Base {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
}

export interface Research extends Base {
  kind: "research";
  status: RunStatus;
  questions: { text: string; status: "todo" | "done" | "error"; error?: string }[];
  claims: Claim[];
  report?: string;
  writtenBy?: string;
  /** AI calls made so far */
  calls: number;
  error?: string;
  /** the claims before the last "check again" */
  before?: { at: number; claims: Claim[] };
}

export type ToolId = "search" | "research" | "write" | "python" | "study" | "recall";
export interface Step {
  id: string;
  title: string;
  tool: ToolId;
  input: string;
  /** "auto" or a head id */
  head: string;
  status: "todo" | "running" | "waiting" | "done" | "error" | "skipped";
  output?: string;
  code?: string;
  usedHead?: string;
  ref?: { kind: "research" | "doc" | "deck"; id: string };
  error?: string;
}
export interface Mission extends Base {
  kind: "mission";
  goal: string;
  note?: string;
  status: RunStatus;
  steps: Step[];
  /** most AI calls it may make before asking again */
  budget: number;
  calls: number;
  error?: string;
  log: { at: number; text: string }[];
}

export interface Doc extends Base {
  kind: "doc";
  content: string;
  versions: { at: number; content: string; note: string }[];
}

export type LabItem = Research | Mission | Doc;

interface LabState {
  items: LabItem[];
  activeResearch: string | null;
  activeMission: string | null;
  put: (i: LabItem) => void;
  patch: <T extends LabItem>(id: string, p: Partial<T> | ((i: T) => Partial<T>)) => void;
  remove: (id: string) => void;
}

/** A run is driven by its browser tab, so one found "running" after a reload is really paused. */
export const settle = <T extends LabItem>(i: T): T => {
  if (i.kind === "doc") return i;
  if (i.kind === "mission" && (i.status === "running" || i.status === "waiting"))
    return { ...i, status: "paused", steps: i.steps.map((s) => (s.status === "running" ? { ...s, status: "todo" as const } : s)) };
  if (i.status === "running") return { ...i, status: "paused" };
  if (i.status === "planning") return { ...i, status: "error", error: "Planning was interrupted. Start it again." };
  return i;
};
export const isBusy = (i: LabItem) => i.kind !== "doc" && (i.status === "running" || i.status === "planning");

export const useLab = create<LabState>()(
  persist(
    (set) => ({
      items: [],
      activeResearch: null,
      activeMission: null,
      put: (i) => set((s) => ({ items: [i, ...s.items.filter((x) => x.id !== i.id)] })),
      patch: (id, p) =>
        set((s) => ({
          items: s.items.map((i) => (i.id === id ? ({ ...i, ...(typeof p === "function" ? p(i as never) : p), updatedAt: Date.now() } as LabItem) : i)),
        })),
      remove: (id) =>
        set((s) => ({
          items: s.items.filter((i) => i.id !== id),
          activeResearch: s.activeResearch === id ? null : s.activeResearch,
          activeMission: s.activeMission === id ? null : s.activeMission,
        })),
    }),
    {
      name: "hydra-lab-v1",
      storage: batchedStorage(),
      partialize: (s) => ({ items: s.items }),
      merge: (saved, cur) => ({ ...cur, items: ((saved as Partial<LabState>)?.items ?? []).map(settle) }),
    },
  ),
);

export const getItem = <K extends LabItem["kind"]>(kind: K, id: string | null | undefined) =>
  useLab.getState().items.find((i): i is Extract<LabItem, { kind: K }> => i.id === id && i.kind === kind);

/** Remove an item but offer it back for a few seconds. */
export function removeWithUndo(item: LabItem, toast: (t: { icon: string; title: string; body?: string; action: { label: string; run: () => void } }, ms: number) => void) {
  useLab.getState().remove(item.id);
  toast({ icon: "🗑️", title: "Deleted", body: item.title, action: { label: "Undo", run: () => useLab.getState().put(item) } }, 7000);
}

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((ok, no) => {
    const t = setTimeout(ok, ms);
    signal.addEventListener("abort", () => (clearTimeout(t), no(new DOMException("Stopped", "AbortError"))), { once: true });
  });

/** One step on the server. Waits and retries twice when the heads are only resting. */
export async function labCall<T>(action: string, body: object, signal: AbortSignal = new AbortController().signal, onWait?: (s: number) => void): Promise<{ data: T; head: string }> {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    const res = await fetch("/api/lab", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, lang: useHydra.getState().settings.lang, ...body }),
      signal,
    });
    const j = await res.json().catch(() => ({}));
    if (res.ok) {
      if (j.usage) useHydra.getState().recordUsage(j.usage as Usage);
      return j;
    }
    const s = Math.max(4, Number(res.headers.get("retry-after")) || 12);
    if (res.status !== 429 || attempt >= 2 || s > 75) throw new Error(j.error ?? `That step failed (error ${res.status}).`);
    onWait?.(s);
    await wait(s * 1000, signal);
  }
}

const now = () => Date.now();

// ───────────────────────── Canvas documents ─────────────────────────

export function createDoc(content: string, title?: string): string {
  const id = uid();
  const t = title ?? (/^#\s+(.+)$/m.exec(content)?.[1] ?? "Untitled");
  useLab.getState().put({ kind: "doc", id, title: t.replace(/[*_`]/g, "").slice(0, 90), content, versions: [], createdAt: now(), updatedAt: now() });
  return id;
}

const MAX_VERSIONS = 20;
/** Save new text and keep what was there before as a version. */
export function saveDoc(id: string, content: string, note: string) {
  useLab.getState().patch<Doc>(id, (d) =>
    d.content === content ? {} : { content, versions: [{ at: now(), content: d.content, note }, ...d.versions].slice(0, MAX_VERSIONS) },
  );
}

/** Split Markdown at its headings, ignoring "#" lines inside code. Joining the parts gives the text back. */
export function sections(md: string): { heading: string; text: string }[] {
  const out: { heading: string; text: string }[] = [];
  let fence = false;
  for (const line of md.split(/(?<=\n)/)) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const h = !fence && /^#{1,6}\s+(.+?)\s*$/.exec(line);
    if (h || !out.length) out.push({ heading: h ? h[1] : "Start", text: line });
    else out[out.length - 1].text += line;
  }
  return out;
}

export const useCanvas = create<{ open: boolean; docId: string | null; show: (id?: string | null) => void; close: () => void }>((set) => ({
  open: false,
  docId: null,
  show: (id) => set((s) => ({ open: true, docId: id === undefined ? s.docId : id })),
  close: () => set({ open: false }),
}));

export const download = (name: string, text: string, type = "text/markdown") => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
export const fileName = (title: string, ext = "md") => `${title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 50) || "hydra"}.${ext}`;
