"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpenText,
  Brain,
  CalendarDays,
  Check,
  FileText,
  Layers,
  Loader2,
  MessageCircleQuestion,
  Mic,
  Network,
  RotateCcw,
  Sparkles,
  Target,
  Trash2,
  Type,
  UploadCloud,
  Volume2,
} from "lucide-react";
import clsx from "clsx";
import Markdown from "../Markdown";
import HudCorners from "../fx/HudCorners";
import ProgressCard from "./ProgressCard";
import Flashcards from "./Flashcards";
import Quiz from "./Quiz";
import MindMap from "./MindMap";
import { ExamPlan, TeachBackView } from "./ExamTools";
import { createDeck, isImage, readFile, readPhotos, runSection, useStudy, useStudyStep, type Deck, type SectionKey } from "@/lib/study";
import { useHydra } from "@/lib/store";
import { LANGUAGES } from "@/lib/personas";
import { speak, stopSpeaking } from "@/lib/voice";
import { useLive } from "@/lib/live";
import { sfx } from "@/lib/sfx";

const TOPICS = ["Photosynthesis", "Newton's laws of motion", "SQL joins", "The French Revolution", "Operating system scheduling", "Indian Constitution basics"];

// ───────────────────────── create ─────────────────────────

function CreatePack() {
  const lang = useHydra((s) => s.settings.lang);
  const [mode, setMode] = useState<"file" | "text" | "topic">("file");
  const [file, setFile] = useState<{ name: string; text: string; pages?: number; photos?: number } | null>(null);
  const [readStep, setReadStep] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [count, setCount] = useState(10);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const setStep = useStudyStep((s) => s.set);

  const onFiles = async (list: FileList | null | undefined) => {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    setError(null);
    setReading(true);
    try {
      const photos = files.filter(isImage);
      if (photos.length) {
        if (photos.length !== files.length) throw new Error("Choose either photos or one document, not both.");
        if (photos.length > 8) throw new Error("Up to 8 photos at a time, please.");
        const r = await readPhotos(photos, setReadStep);
        setFile({
          name: photos.length === 1 ? photos[0].name : `${photos.length} photos of notes`,
          text: r.text,
          photos: photos.length,
        });
      } else {
        const r = await readFile(files[0]);
        setFile({ name: files[0].name, text: r.text, pages: r.pages });
      }
      sfx("click");
    } catch (e) {
      setFile(null);
      setError(e instanceof Error ? e.message : "Could not read that file");
    } finally {
      setReading(false);
      setReadStep(null);
    }
  };

  const ready = mode === "file" ? !!file : mode === "text" ? text.trim().length >= 40 : topic.trim().length >= 2;

  const go = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    sfx("send");
    useLive.getState().setMode("thinking");
    const inputData =
      mode === "file"
        ? { kind: "file" as const, name: file!.name, text: file!.text, pages: file!.pages }
        : mode === "text"
          ? { kind: "text" as const, name: text.trim().split("\n")[0].slice(0, 60), text: text.trim() }
          : { kind: "topic" as const, name: topic.trim(), text: topic.trim() };
    try {
      await createDeck({ ...inputData, lang, difficulty, count }, (s) => setStep(s));
      sfx("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setStep(null);
      setBusy(false);
      useLive.getState().setMode("idle");
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 pb-10 pt-6 sm:px-6">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-glow/30 to-glow-2/30 text-2xl shadow-[0_0_40px_-10px_var(--glow)]">
          📚
        </div>
        <div className="mt-4 text-xs uppercase tracking-[0.35em] text-ink-faint">Study Mode</div>
        <h1 className="mt-2 font-display text-3xl font-semibold leading-tight sm:text-4xl">
          Turn anything into a <span className="hydra-title">study pack</span>
        </h1>
        <p className="mx-auto mt-2 max-w-lg text-sm text-ink-dim">
          Summary, flashcards, a quiz and a mind map, built by Hydra&apos;s heads in seconds.
        </p>
      </motion.div>

      <ProgressCard />

      <div className="glass relative mt-5 rounded-[28px] p-4 sm:p-6">
        <HudCorners size={18} inset={-3} pulse />
        <div className="flex rounded-2xl border border-line bg-white/[0.03] p-1" role="tablist">
          {(
            [
              { id: "file", icon: <UploadCloud size={15} />, label: "Upload" },
              { id: "text", icon: <FileText size={15} />, label: "Paste notes" },
              { id: "topic", icon: <Type size={15} />, label: "Topic" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={mode === t.id}
              onClick={() => setMode(t.id)}
              className={clsx(
                "relative flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-medium transition",
                mode === t.id ? "text-abyss-0" : "text-ink-dim hover:text-ink",
              )}
            >
              {mode === t.id && <motion.span layoutId="study-mode" className="absolute inset-0 rounded-xl bg-glow shadow-[0_0_16px_rgb(var(--glow-rgb)/0.6)]" />}
              <span className="relative flex items-center gap-1.5">
                {t.icon}
                {t.label}
              </span>
            </button>
          ))}
        </div>

        <div className="mt-4">
          {mode === "file" && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                void onFiles(e.dataTransfer.files);
              }}
              onClick={() => input.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && input.current?.click()}
              className={clsx(
                "flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed px-4 py-10 text-center transition",
                drag ? "border-glow bg-glow/10" : file ? "border-glow/50 bg-glow/5" : "border-line hover:border-glow/40 hover:bg-white/[0.02]",
              )}
            >
              <input
                ref={input}
                type="file"
                accept=".pdf,.txt,.md,.markdown,application/pdf,text/plain,image/png,image/jpeg,image/webp"
                multiple
                className="hidden"
                onChange={(e) => {
                  void onFiles(e.target.files);
                  e.target.value = "";
                }}
              />
              {reading ? (
                <>
                  <Loader2 size={30} className="animate-spin text-glow" />
                  <div className="mt-3 text-sm text-ink-dim">{readStep ?? "Reading your file…"}</div>
                  {readStep && <div className="mt-1 text-xs text-ink-faint">Hydra&apos;s vision head is transcribing your notes</div>}
                </>
              ) : file ? (
                <>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-glow/15 text-glow">
                    <Check size={24} />
                  </div>
                  <div className="mt-3 max-w-full truncate px-4 text-sm font-medium text-ink">{file.name}</div>
                  <div className="mt-1 text-xs text-ink-faint">
                    {file.photos ? `${file.photos} photo${file.photos > 1 ? "s" : ""} transcribed · ` : file.pages ? `${file.pages} pages · ` : ""}
                    {file.text.length.toLocaleString()} characters · tap to change
                  </div>
                </>
              ) : (
                <>
                  <motion.div animate={{ y: [0, -6, 0] }} transition={{ duration: 2.4, repeat: Infinity }}>
                    <UploadCloud size={36} className="text-glow" />
                  </motion.div>
                  <div className="mt-3 text-sm font-medium text-ink">Drop a PDF, or photos of your notes 📸</div>
                  <div className="mt-1 text-xs text-ink-faint">
                    PDF, TXT, Markdown · or up to 8 photos (even handwritten) · tap to choose
                  </div>
                </>
              )}
            </div>
          )}

          {mode === "text" && (
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={9}
              placeholder="Paste your class notes, a chapter, or an article here…"
              className="w-full resize-y rounded-3xl border border-line bg-white/[0.03] p-4 text-[16px] leading-relaxed text-ink placeholder:text-ink-faint focus:border-glow/50 focus:outline-none sm:text-sm"
            />
          )}

          {mode === "topic" && (
            <div>
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && void go()}
                placeholder="e.g. Photosynthesis, Binary search trees, Mughal Empire…"
                className="w-full rounded-2xl border border-line bg-white/[0.03] px-4 py-3.5 text-[16px] text-ink placeholder:text-ink-faint focus:border-glow/50 focus:outline-none sm:text-sm"
              />
              <div className="mt-3 flex flex-wrap gap-1.5">
                {TOPICS.map((t) => (
                  <button
                    key={t}
                    onClick={() => setTopic(t)}
                    className="rounded-full border border-line px-3 py-1.5 text-xs text-ink-dim transition hover:border-glow/40 hover:text-ink"
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 text-[11px] uppercase tracking-[0.18em] text-ink-faint">Difficulty</div>
            <div className="flex rounded-2xl border border-line bg-white/[0.03] p-1">
              {(["easy", "medium", "hard"] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => setDifficulty(d)}
                  className={clsx(
                    "flex-1 rounded-xl py-2 text-xs font-medium capitalize transition",
                    difficulty === d ? "bg-white/10 text-ink" : "text-ink-faint hover:text-ink",
                  )}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1.5 text-[11px] uppercase tracking-[0.18em] text-ink-faint">Cards & questions</div>
            <div className="flex rounded-2xl border border-line bg-white/[0.03] p-1">
              {[6, 10, 15].map((n) => (
                <button
                  key={n}
                  onClick={() => setCount(n)}
                  className={clsx(
                    "flex-1 rounded-xl py-2 text-xs font-medium transition",
                    count === n ? "bg-white/10 text-ink" : "text-ink-faint hover:text-ink",
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-3 text-xs text-ink-faint">
          Language: <span className="text-ink-dim">{LANGUAGES.find((l) => l.id === lang)?.label}</span> (change it in the top bar)
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger-soft" role="alert">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {error}
          </div>
        )}

        <motion.button
          whileTap={{ scale: 0.98 }}
          onClick={() => void go()}
          disabled={!ready || busy}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-glow via-[var(--sky)] to-glow-2 px-4 py-4 font-display text-sm font-semibold tracking-wide text-abyss-0 shadow-[0_0_40px_-8px_rgb(var(--glow-rgb)/0.8)] transition disabled:from-white/10 disabled:via-white/10 disabled:to-white/10 disabled:text-ink-faint disabled:shadow-none"
        >
          {busy ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
          {busy ? "Building your pack…" : "Create study pack"}
        </motion.button>
      </div>
    </div>
  );
}

// ───────────────────────── deck ─────────────────────────

const TABS: { key: SectionKey; label: string; icon: React.ReactNode }[] = [
  { key: "summary", label: "Summary", icon: <BookOpenText size={15} /> },
  { key: "flashcards", label: "Flashcards", icon: <Layers size={15} /> },
  { key: "quiz", label: "Quiz", icon: <Target size={15} /> },
  { key: "mindmap", label: "Mind map", icon: <Network size={15} /> },
];

const PENDING_TEXT: Record<SectionKey, string> = {
  summary: "Leviathan is writing your summary…",
  flashcards: "Sprite is crafting flashcards…",
  quiz: "Viper is setting the quiz…",
  mindmap: "Mapping out the topic…",
};

function Pending({ k }: { k: SectionKey }) {
  return (
    <div className="mx-auto max-w-xl py-10 text-center">
      <div className="relative mx-auto h-16 w-16">
        <div className="absolute inset-0 animate-ping rounded-full bg-glow/20" />
        <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-glow/10 text-glow">
          <Brain size={28} className="animate-pulse" />
        </div>
      </div>
      <div className="shimmer mt-5 text-sm">{PENDING_TEXT[k]}</div>
      <div className="mx-auto mt-6 max-w-md space-y-2.5">
        {[92, 78, 85, 60].map((w, i) => (
          <div key={i} className="h-3 animate-pulse rounded-full bg-white/5" style={{ width: `${w}%`, animationDelay: `${i * 120}ms` }} />
        ))}
      </div>
    </div>
  );
}

function DeckView({ deck, onAsk }: { deck: Deck; onAsk: (text: string) => void }) {
  const [tab, setTab] = useState<SectionKey | "teach" | "exam">("summary");
  const setActive = useStudy((s) => s.setActive);
  const remove = useStudy((s) => s.remove);
  const step = useStudyStep((s) => s.step);
  const speaking = useLive((s) => s.speakingMsgId === `study-${deck.id}`);
  const extra = tab === "teach" || tab === "exam";
  const status = extra ? null : deck.status[tab];
  const doneCount = Object.values(deck.status).filter((s) => s === "done").length;

  return (
    <div className="mx-auto max-w-4xl px-4 pb-10 pt-4 sm:px-6">
      <div className="flex items-start gap-3">
        <button
          onClick={() => setActive(null)}
          className="glass mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-dim hover:text-ink"
          aria-label="New study pack"
          title="New study pack"
        >
          <ArrowLeft size={17} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] uppercase tracking-[0.25em] text-ink-faint">Study pack</div>
          <h1 className="truncate font-display text-2xl font-semibold text-ink sm:text-3xl">{deck.title}</h1>
          <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
            <span className="rounded-full border border-line px-2 py-0.5 text-ink-dim">
              {deck.source.kind === "file" ? "📄" : deck.source.kind === "text" ? "📝" : "💡"} {deck.source.name}
              {deck.source.pages ? ` · ${deck.source.pages} pages` : ""}
            </span>
            <span className="rounded-full border border-line px-2 py-0.5 capitalize text-ink-dim">{deck.difficulty}</span>
            <span className="rounded-full border border-line px-2 py-0.5 text-ink-dim">{LANGUAGES.find((l) => l.id === deck.lang)?.label}</span>
            {deck.bestScore != null && <span className="rounded-full border border-gold/40 px-2 py-0.5 text-gold">🏆 best {deck.bestScore}%</span>}
          </div>
        </div>
        <button
          onClick={() => confirm("Delete this study pack?") && remove(deck.id)}
          className="mt-1 rounded-xl p-2 text-ink-faint hover:bg-danger/10 hover:text-danger"
          aria-label="Delete study pack"
        >
          <Trash2 size={17} />
        </button>
      </div>

      <AnimatePresence>
        {doneCount < 4 && step && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-4 flex items-center gap-2 rounded-2xl border border-glow/25 bg-glow/5 px-4 py-2.5 text-sm"
          >
            <Loader2 size={15} className="animate-spin text-glow" />
            <span className="shimmer">{step}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="sticky top-0 z-10 -mx-4 mt-5 bg-gradient-to-b from-abyss-0/80 to-transparent px-4 pb-3 pt-1 backdrop-blur-[2px] sm:mx-0 sm:px-0">
        <div className="glass flex gap-1 overflow-x-auto rounded-2xl p-1">
          {TABS.map((t) => {
            const s = deck.status[t.key];
            return (
              <button
                key={t.key}
                onClick={() => {
                  sfx("click");
                  setTab(t.key);
                }}
                className={clsx(
                  "relative flex min-w-max flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                  tab === t.key ? "text-ink" : "text-ink-faint hover:text-ink",
                )}
              >
                {tab === t.key && <motion.span layoutId="deck-tab" className="absolute inset-0 rounded-xl border border-glow/40 bg-glow/10" />}
                <span className="relative flex items-center gap-1.5">
                  {t.icon}
                  {t.label}
                  {s === "pending" && <Loader2 size={12} className="animate-spin text-glow" />}
                  {s === "error" && <AlertTriangle size={12} className="text-danger" />}
                  {s === "done" && t.key === "flashcards" && deck.cards && (
                    <span className="rounded-full bg-white/10 px-1.5 text-[10px]">{deck.cards.length}</span>
                  )}
                  {s === "done" && t.key === "quiz" && deck.questions && (
                    <span className="rounded-full bg-white/10 px-1.5 text-[10px]">{deck.questions.length}</span>
                  )}
                </span>
              </button>
            );
          })}
          {(
            [
              ["teach", "Teach back", <Mic key="i" size={15} />],
              ["exam", "Exam plan", <CalendarDays key="i" size={15} />],
            ] as const
          ).map(([id, label, icon]) => (
            <button
              key={id}
              onClick={() => {
                sfx("click");
                setTab(id);
              }}
              className={clsx("relative flex min-w-max flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-medium transition", tab === id ? "text-ink" : "text-ink-faint hover:text-ink")}
            >
              {tab === id && <motion.span layoutId="deck-tab" className="absolute inset-0 rounded-xl border border-glow/40 bg-glow/10" />}
              <span className="relative flex items-center gap-1.5">
                {icon} {label}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2">
        {tab === "exam" && <ExamPlan deck={deck} />}
        {tab === "teach" && (deck.status.summary === "done" || deck.material ? <TeachBackView deck={deck} /> : <Pending k="summary" />)}
        {!extra && status === "pending" && <Pending k={tab} />}
        {!extra && status === "error" && (
          <div className="mx-auto max-w-md py-10 text-center">
            <AlertTriangle size={28} className="mx-auto text-danger" />
            <div className="mt-3 text-sm text-ink">This part didn&apos;t come out right.</div>
            <div className="mt-1 text-xs text-ink-faint">{deck.errors[tab]}</div>
            <button
              onClick={() => void runSection(deck.id, tab)}
              className="mx-auto mt-4 flex items-center gap-2 rounded-full border border-glow/40 bg-glow/10 px-4 py-2 text-sm text-glow hover:bg-glow/20"
            >
              <RotateCcw size={14} /> Try again
            </button>
          </div>
        )}
        {status === "done" && (
          <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            {tab === "summary" && deck.summary && (
              <div className="space-y-4">
                <div className="glass relative overflow-hidden rounded-[28px] p-5 sm:p-7">
                  <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-glow/20 blur-3xl" />
                  <Markdown content={deck.summary.summary} />
                  <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
                    <button
                      onClick={() => (speaking ? stopSpeaking() : void speak(deck.summary!.summary, `study-${deck.id}`, "professor"))}
                      className={clsx(
                        "flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs transition",
                        speaking ? "border-glow/60 bg-glow/15 text-glow" : "border-line text-ink-dim hover:text-ink",
                      )}
                    >
                      <Volume2 size={14} /> {speaking ? "Stop" : "Listen to summary"}
                    </button>
                    <button
                      onClick={() =>
                        onAsk(
                          `I'm studying "${deck.title}". Here is my summary:\n\n${deck.summary!.summary}\n\nHelp me understand it deeply. Start by asking me which part feels hardest, then explain it simply with an example.`,
                        )
                      }
                      className="flex items-center gap-1.5 rounded-full border border-glow-2/40 bg-glow-2/10 px-3.5 py-2 text-xs text-violet-soft hover:bg-glow-2/20"
                    >
                      <MessageCircleQuestion size={14} /> Ask the Professor about this
                    </button>
                  </div>
                </div>
                {deck.summary.terms.length > 0 && (
                  <div>
                    <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-faint">Key terms</div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {deck.summary.terms.map((t, i) => (
                        <motion.div
                          key={t.term}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.04 }}
                          className="rounded-2xl border border-line bg-white/[0.025] p-3.5"
                        >
                          <div className="text-sm font-semibold text-glow">{t.term}</div>
                          <div className="mt-0.5 text-[13px] leading-relaxed text-ink-dim">{t.meaning}</div>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {tab === "flashcards" && <Flashcards deck={deck} />}
            {tab === "quiz" && <Quiz deck={deck} />}
            {tab === "mindmap" && deck.mindmap && (
              <div className="glass rounded-[28px] p-4 sm:p-6">
                <MindMap root={deck.mindmap} />
              </div>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
}

export default function StudyView({ onAsk }: { onAsk: (text: string) => void }) {
  const deck = useStudy((s) => s.decks.find((d) => d.id === s.activeId) ?? null);
  return <div className="h-full">{deck ? <DeckView key={deck.id} deck={deck} onAsk={onAsk} /> : <CreatePack />}</div>;
}
