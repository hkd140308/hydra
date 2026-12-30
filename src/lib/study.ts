"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { batchedStorage } from "./storage";
import { useHydra, uid, type Usage } from "./store";
import { earn } from "./progress";
import type { Language } from "./personas";

export type SectionKey = "summary" | "flashcards" | "quiz" | "mindmap";
export type SectionStatus = "pending" | "done" | "error";

export interface MapNode {
  label: string;
  children?: MapNode[];
}

export interface TeachBack {
  at: number;
  score: number;
  got: string[];
  missed: string[];
  wrong: { said: string; actually: string }[];
  next: string;
}

export interface Deck {
  id: string;
  title: string;
  createdAt: number;
  source: { kind: "file" | "text" | "topic"; name: string; chars: number; pages?: number };
  lang: Language;
  difficulty: "easy" | "medium" | "hard";
  material: string;
  status: Record<SectionKey, SectionStatus>;
  errors: Partial<Record<SectionKey, string>>;
  summary?: { summary: string; terms: { term: string; meaning: string }[] };
  cards?: { front: string; back: string }[];
  questions?: { question: string; options: string[]; answer: number; explanation: string }[];
  mindmap?: MapNode;
  known?: number[]; // flashcard indexes marked "got it"
  bestScore?: number; // best quiz %
  /** exam date, YYYY-MM-DD */
  examOn?: string;
  /** "teach it back" attempts, newest last */
  teach?: TeachBack[];
}

interface StudyState {
  decks: Deck[];
  activeId: string | null;
  setActive: (id: string | null) => void;
  upsert: (d: Deck) => void;
  patch: (id: string, p: Partial<Deck> | ((d: Deck) => Partial<Deck>)) => void;
  remove: (id: string) => void;
}

export const useStudy = create<StudyState>()(
  persist(
    (set) => ({
      decks: [],
      activeId: null,
      setActive: (activeId) => set({ activeId }),
      upsert: (d) => set((s) => ({ decks: [d, ...s.decks.filter((x) => x.id !== d.id)] })),
      patch: (id, p) =>
        set((s) => ({ decks: s.decks.map((d) => (d.id === id ? { ...d, ...(typeof p === "function" ? p(d) : p) } : d)) })),
      remove: (id) => set((s) => ({ decks: s.decks.filter((d) => d.id !== id), activeId: s.activeId === id ? null : s.activeId })),
    }),
    { name: "hydra-study-v1", storage: batchedStorage() },
  ),
);

export { useView } from "./view";

// ───────────────────────── reading files ─────────────────────────

export const MAX_FILE_MB = 20;

export const isImage = (f: File) => /^image\/(png|jpe?g|webp|heic|heif)$/i.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name);

/** Shrink a photo on-device (max 1600px, JPEG) so it uploads fast and fits the model's limits. */
async function photoToDataUrl(file: File): Promise<string> {
  const bmp = await createImageBitmap(file).catch(() => {
    throw new Error(`Couldn't open ${file.name}. Use a JPG, PNG or WebP photo.`);
  });
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}

/** Read photos of notes (handwritten or printed) with Hydra's vision head. */
export async function readPhotos(files: File[], onStep: (s: string) => void): Promise<{ text: string; pages: number }> {
  const parts: string[] = [];
  for (let i = 0; i < files.length; i++) {
    onStep(`Reading photo ${i + 1} of ${files.length}…`);
    const image = await photoToDataUrl(files[i]);
    const d = await api({ action: "ocr", image, material: "-" });
    parts.push(files.length > 1 ? `--- Page ${i + 1} ---\n${d.text}` : d.text);
  }
  const text = parts.join("\n\n").trim();
  if (text.replace(/\s/g, "").length < 20) throw new Error("Hydra couldn't find readable text in those photos.");
  return { text, pages: files.length };
}

export async function readFile(file: File): Promise<{ text: string; pages?: number }> {
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`That file is over ${MAX_FILE_MB} MB.`);
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf") || file.type === "application/pdf") return readPdf(file);
  if (/\.(txt|md|markdown|csv|json|html?)$/.test(name) || file.type.startsWith("text/")) {
    return { text: await file.text() };
  }
  throw new Error("Hydra can read PDFs, photos (JPG/PNG/WebP), TXT and Markdown. For Word files, save as PDF first.");
}

async function readPdf(file: File): Promise<{ text: string; pages: number }> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = Math.min(doc.numPages, 120);
  const parts: string[] = [];
  for (let i = 1; i <= pages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    let line = "";
    const lines: string[] = [];
    for (const item of tc.items as { str?: string; hasEOL?: boolean }[]) {
      if (typeof item.str !== "string") continue;
      line += item.str;
      if (item.hasEOL) {
        lines.push(line);
        line = "";
      } else line += " ";
    }
    if (line.trim()) lines.push(line);
    parts.push(lines.join("\n"));
  }
  const text = parts.join("\n\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (text.replace(/\s/g, "").length < 80)
    throw new Error("This PDF looks scanned (it's pictures, not text). Paste the text instead, or use a text-based PDF.");
  return { text, pages: doc.numPages };
}

// ───────────────────────── calling the API ─────────────────────────

async function api(body: Record<string, unknown>) {
  const res = await fetch("/api/study", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error ?? `Request failed (${res.status})`);
  if (j.usage) useHydra.getState().recordUsage(j.usage as Usage);
  return j.data;
}

const DIRECT_LIMIT = 14000; // characters sent in one pass
const CHUNK = 9000;
const MAX_CHUNKS = 9;
const HEAD_ROTATION = ["sprite", "viper", "leviathan"];

/** Long documents are condensed chunk-by-chunk across all heads first. */
async function prepareMaterial(text: string, title: string, lang: Language, onStep: (s: string) => void): Promise<string> {
  const clean = text.trim();
  if (clean.length <= DIRECT_LIMIT) return clean;
  const chunks: string[] = [];
  for (let i = 0; i < clean.length && chunks.length < MAX_CHUNKS; i += CHUNK) chunks.push(clean.slice(i, i + CHUNK));
  const notes: string[] = new Array(chunks.length);
  let done = 0;
  onStep(`Reading your material (0/${chunks.length} parts)…`);
  // three at a time: one per head, so each head's per-minute limit is respected
  for (let i = 0; i < chunks.length; i += 3) {
    await Promise.all(
      chunks.slice(i, i + 3).map(async (c, k) => {
        const idx = i + k;
        const d = await api({ action: "condense", material: c, title, lang, prefer: HEAD_ROTATION[idx % 3] });
        notes[idx] = d.notes;
        done += 1;
        onStep(`Reading your material (${done}/${chunks.length} parts)…`);
      }),
    );
  }
  return notes.join("\n\n").slice(0, 16000);
}

export interface CreateInput {
  kind: "file" | "text" | "topic";
  name: string;
  text: string;
  pages?: number;
  lang: Language;
  difficulty: "easy" | "medium" | "hard";
  count: number;
}

/** Build a study pack. Sections fill in independently as they finish. */
export async function createDeck(input: CreateInput, onStep: (s: string) => void): Promise<string> {
  const st = useStudy.getState();
  const id = uid();
  const topicOnly = input.kind === "topic";
  const deck: Deck = {
    id,
    title: input.name.replace(/\.(pdf|txt|md|markdown)$/i, "").slice(0, 80) || "Study pack",
    createdAt: Date.now(),
    source: { kind: input.kind, name: input.name, chars: input.text.length, pages: input.pages },
    lang: input.lang,
    difficulty: input.difficulty,
    material: "",
    status: { summary: "pending", flashcards: "pending", quiz: "pending", mindmap: "pending" },
    errors: {},
  };
  st.upsert(deck);
  st.setActive(id);

  let material: string;
  try {
    material = topicOnly ? `Topic to study: ${input.text}` : await prepareMaterial(input.text, deck.title, input.lang, onStep);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Could not read the material";
    st.patch(id, {
      status: { summary: "error", flashcards: "error", quiz: "error", mindmap: "error" },
      errors: { summary: msg, flashcards: msg, quiz: msg, mindmap: msg },
    });
    return id;
  }
  st.patch(id, { material });
  onStep("Hydra's heads are building your pack…");
  await Promise.all([
    runSection(id, "summary"),
    runSection(id, "flashcards", input.count),
    runSection(id, "quiz", input.count),
  ]);
  // The mind map works from the summary when available (smaller input, less waiting).
  await runSection(id, "mindmap");
  const done = useStudy.getState().decks.find((d) => d.id === id);
  if (done && Object.values(done.status).some((x) => x === "done")) earn({ type: "pack" });
  return id;
}

/** Generate (or retry) one section of a deck. */
export async function runSection(id: string, key: SectionKey, count?: number) {
  const st = useStudy.getState();
  const d = st.decks.find((x) => x.id === id);
  if (!d) return;
  st.patch(id, (x) => ({ status: { ...x.status, [key]: "pending" }, errors: { ...x.errors, [key]: undefined } }));
  const n = count ?? (key === "quiz" ? d.questions?.length : d.cards?.length) ?? 10;
  const material = key === "mindmap" && d.summary ? d.summary.summary : d.material;
  try {
    const body = { action: key, material, title: d.title, lang: d.lang, count: n, difficulty: d.difficulty };
    let data;
    try {
      data = await api(body);
    } catch (first) {
      // Free-tier limits clear within seconds: pause and try once more before giving up.
      if (!/resting|limit|busy|try again|malformed/i.test(first instanceof Error ? first.message : "")) throw first;
      await new Promise((r) => setTimeout(r, 8000));
      data = await api(body);
    }
    useStudy.getState().patch(id, (x) => {
      const status = { ...x.status, [key]: "done" as const };
      if (key === "summary")
        return { status, summary: { summary: data.summary, terms: data.terms }, title: data.title || x.title };
      if (key === "flashcards") return { status, cards: data.cards, known: [] };
      if (key === "quiz") return { status, questions: data.questions };
      return { status, mindmap: data.root };
    });
  } catch (e) {
    useStudy.getState().patch(id, (x) => ({
      status: { ...x.status, [key]: "error" },
      errors: { ...x.errors, [key]: e instanceof Error ? e.message : "Failed" },
    }));
  }
}

/** Mark the learner's own explanation against the pack's material. */
export async function teachBack(id: string, explanation: string): Promise<void> {
  const d = useStudy.getState().decks.find((x) => x.id === id);
  if (!d) return;
  const data = await api({ action: "teachback", material: d.summary?.summary ?? d.material, explanation, title: d.title, lang: d.lang });
  useStudy.getState().patch(id, (x) => ({ teach: [...(x.teach ?? []), { at: Date.now(), ...data }].slice(-10) }));
}

/** Live progress text while a pack is being built. */
export const useStudyStep = create<{ step: string | null; set: (s: string | null) => void }>((set) => ({
  step: null,
  set: (step) => set({ step }),
}));
