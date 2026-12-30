"use client";

import { memo, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, BookOpen, Brain, Check, ChevronDown, Copy, Globe, Loader2, PanelRight, Pencil, RotateCcw, Search, Share2, Square, Swords, Volume2, Rocket } from "lucide-react";
import clsx from "clsx";
import Markdown from "./Markdown";
import CouncilPanel from "./CouncilPanel";
import DisagreementMap from "./DisagreementMap";
import { withCitations, favicon } from "@/lib/cite";
import { createShare, shareLink } from "@/lib/share";
import { guessTitle, isPreviewable, usePreview } from "@/lib/code";
import { useHydra, type Message } from "@/lib/store";
import { getHead } from "@/lib/models";
import { getPersona } from "@/lib/personas";
import { usePersonaColor } from "@/lib/useTheme";
import { inkOf } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { memoryClick } from "./lab/bits";
import { createDoc, useCanvas } from "@/lib/lab";
import { useLive } from "@/lib/live";
import { speak, stopSpeaking } from "@/lib/voice";

interface Props {
  msg: Message;
  /** the user question this answer replies to (for sharing) */
  question?: string;
  personaId: string;
  streaming: boolean;
  onRegenerate: () => void;
  /** set only on the newest normal answer: get a second opinion from all three heads */
  onAskAll?: () => void;
  onEdit: (text: string) => void;
}

function Action({ onClick, label, children, active }: { onClick: () => void; label: string; children: React.ReactNode; active?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={clsx(
        "tap flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs transition",
        active ? "bg-glow/15 text-glow" : "text-ink-faint hover:bg-white/5 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

/** Which memories this answer was given. Shown so nothing about the user is used silently. */
function MemoryReceipt({ memories }: { memories: { id: string; text: string }[] }) {
  return (
    <details className="mt-3 text-xs text-ink-faint">
      <summary className="tap inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-lg py-1 hover:text-ink">
        <Brain size={13} /> Hydra was shown {memories.length} {memories.length === 1 ? "memory" : "memories"} for this
      </summary>
      <ul className="mt-1 space-y-1 border-l border-line pl-3">
        {memories.map((m) => (
          <li key={m.id}>{m.text}</li>
        ))}
      </ul>
      <button onClick={memoryClick} className="tap mt-1.5 flex items-center text-glow hover:underline">
        Correct or remove these
      </button>
    </details>
  );
}

function MessageItem({ msg, question = "", personaId, streaming, onRegenerate, onAskAll, onEdit }: Props) {
  const [copied, setCopied] = useState(false);
  const [showThoughts, setShowThoughts] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(msg.content);
  const [share, setShare] = useState<{ state: "idle" | "busy" | "copied" | "shared" | "error"; error?: string }>({ state: "idle" });
  const speakingId = useLive((s) => s.speakingMsgId);
  const persona = getPersona(personaId);
  const personaColor = usePersonaColor(persona.color);

  const copy = () => {
    void navigator.clipboard.writeText(msg.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const previewable = msg.role === "assistant" && !msg.council && isPreviewable(msg.content);
  const showPreview = usePreview((s) => s.show);
  const previewOpenFor = usePreview((s) => (s.open ? s.msgId : null));
  // Auto-open the live preview once, the moment a website finishes generating (laptop screens).
  const wasStreaming = useRef(streaming);
  useEffect(() => {
    if (wasStreaming.current && !streaming && previewable && window.matchMedia("(min-width: 1024px)").matches) showPreview(msg.id, msg.content);
    wasStreaming.current = streaming;
  }, [streaming, previewable, showPreview, msg.id, msg.content]);

  if (msg.role === "user") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 24 }}
        className="group flex flex-col items-end"
      >
        {editing ? (
          <div className="glass w-full max-w-[85%] rounded-3xl p-3">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={Math.min(8, draft.split("\n").length + 1)}
              className="w-full resize-none bg-transparent text-[0.95rem] text-ink outline-none"
              autoFocus
            />
            <div className="mt-2 flex justify-end gap-2">
              <button onClick={() => setEditing(false)} className="rounded-xl px-3 py-1.5 text-xs text-ink-dim hover:bg-white/5">
                Cancel
              </button>
              <button
                onClick={() => {
                  setEditing(false);
                  if (draft.trim()) onEdit(draft.trim());
                }}
                className="rounded-xl bg-glow px-3 py-1.5 text-xs font-semibold text-abyss-0 shadow-[0_0_20px_rgb(var(--glow-rgb)/0.5)]"
              >
                Save & ask again
              </button>
            </div>
          </div>
        ) : (
          <div
            className="max-w-[85%] whitespace-pre-wrap rounded-3xl rounded-br-lg border border-glow/25 px-4 py-3 text-[0.95rem] leading-relaxed text-ink shadow-[0_10px_40px_-15px_rgb(var(--glow-rgb)/0.45)]"
            style={{ background: "linear-gradient(135deg, rgb(var(--glow-rgb)/0.16), rgb(var(--glow-3-rgb)/0.12) 60%, rgb(var(--glow-2-rgb)/0.14))" }}
          >
            {msg.content}
          </div>
        )}
        {!editing && (
          <div className="mt-1 flex gap-0.5 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
            <Action onClick={copy} label="Copy">
              {copied ? <Check size={14} /> : <Copy size={14} />}
            </Action>
            <Action
              onClick={() => {
                setDraft(msg.content);
                setEditing(true);
              }}
              label="Edit"
            >
              <Pencil size={14} />
            </Action>
          </div>
        )}
      </motion.div>
    );
  }

  const head = getHead(msg.headId ?? "");
  const thinking = streaming && !msg.content && !msg.error;
  const { text: shown, sources } = withCitations(msg.content, msg.tools);
  const searches = (msg.tools ?? []).filter((t) => t.kind === "search" && t.query);
  const reading = (msg.tools ?? []).filter((t) => t.kind === "open" && t.results[0]);
  const judging = !!msg.council && msg.council.phase !== "done";
  const fresh = Date.now() - msg.createdAt < 10_000;


  const doShare = async () => {
    if (share.state === "busy") return;
    setShare({ state: "busy" });
    try {
      const url = await createShare({
        question,
        answer: shown,
        persona: personaId,
        head: msg.headId,
        sources,
        council: !!msg.council,
      });
      setShare({ state: await shareLink(url, question.slice(0, 90)) });
    } catch (e) {
      setShare({ state: "error", error: e instanceof Error ? e.message : "Couldn't share" });
    }
    setTimeout(() => setShare({ state: "idle" }), 3200);
  };
  const isSpeaking = speakingId === msg.id;
  const tps = msg.usage?.completionTime ? Math.round(msg.usage.completion / msg.usage.completionTime) : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 200, damping: 24 }}
      className="group flex gap-3"
    >
      <div className="relative mt-1 hidden h-9 w-9 shrink-0 sm:block">
        <div
          className={clsx("absolute inset-0 rounded-full blur-md", (thinking || streaming || isSpeaking) && "animate-pulse")}
          style={{ background: personaColor, opacity: 0.45 }}
        />
        <div className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-abyss-2 text-lg">
          {persona.emoji}
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-display font-semibold tracking-wide" style={{ color: inkOf(personaColor) }}>
            {persona.name}
          </span>
          {msg.headId && (
            <span
              className="rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-[0.14em]"
              style={{ borderColor: head.color + "55", color: inkOf(head.color) }}
            >
              {msg.council ? `judged by ${head.name}` : `${head.name} head`}
            </span>
          )}
          {!!msg.tools?.length && (
            <span className="flex items-center gap-1 rounded-full border border-glow-3/40 px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] text-glow-3">
              <Globe size={10} /> web
            </span>
          )}
        </div>

        {msg.council && <CouncilPanel council={msg.council} live={streaming} />}

        <motion.div
          className="glass relative overflow-hidden rounded-3xl rounded-tl-lg px-4 py-3.5 sm:px-5"
          initial={fresh ? { clipPath: "inset(0 0 100% 0 round 24px)" } : false}
          animate={{ clipPath: "inset(0 0 0% 0 round 24px)" }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        >
          {fresh && (
            <motion.span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 z-10 h-10"
              style={{ background: "linear-gradient(180deg, transparent, rgb(var(--glow-rgb)/0.25), transparent)" }}
              initial={{ top: "-10%", opacity: 1 }}
              animate={{ top: "110%", opacity: 0 }}
              transition={{ duration: 0.9, ease: "easeInOut" }}
            />
          )}
          <span aria-hidden className="pointer-events-none absolute left-0 top-3 h-8 w-[2px] rounded-full" style={{ background: personaColor, boxShadow: `0 0 10px ${personaColor}` }} />
          <div
            className="pointer-events-none absolute -top-24 right-0 h-48 w-48 rounded-full opacity-20 blur-3xl"
            style={{ background: personaColor }}
          />

          {!!msg.reasoning && (
            <div className="mb-3">
              <button
                onClick={() => setShowThoughts((v) => !v)}
                className="hit flex items-center gap-2 rounded-full border border-glow-2/30 bg-glow-2/10 px-3 py-1 text-xs text-violet-soft transition hover:bg-glow-2/20"
              >
                <Brain size={13} />
                <span className={clsx(thinking && "shimmer")}>{thinking ? "Thinking…" : "Hydra's thoughts"}</span>
                <ChevronDown size={13} className={clsx("transition", showThoughts && "rotate-180")} />
              </button>
              <AnimatePresence initial={false}>
                {showThoughts && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="mt-2 max-h-60 overflow-y-auto whitespace-pre-wrap rounded-2xl border-l-2 border-glow-2/50 bg-glow-2/5 px-3 py-2 font-mono text-[12px] leading-relaxed text-violet-soft">
                      {msg.reasoning}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {msg.council && streaming && !msg.content && (
            <div className="flex items-center gap-3 py-1">
              <span className="text-lg">⚖️</span>
              <span className="shimmer text-sm">
                {msg.council.phase === "judging" ? "The judge is weighing the answers…" : "Waiting for the heads to finish…"}
              </span>
            </div>
          )}

          {msg.council && !!msg.content && (
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-violet-soft">
              ⚖️ Council verdict
            </div>
          )}

          {(searches.length > 0 || (msg.searching && reading.length > 0)) && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {searches.map((t) => (
                <span
                  key={"s" + t.index}
                  className="flex max-w-full items-center gap-1.5 rounded-full border border-glow-3/30 bg-glow-3/10 px-2.5 py-1 text-[11.5px] text-blue-soft"
                >
                  <Search size={11} className={clsx(msg.searching && "animate-pulse")} />
                  <span className="truncate">{t.query}</span>
                </span>
              ))}
              {msg.searching &&
                reading.map((t) => (
                  <span key={"o" + t.index} className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[11.5px] text-ink-dim">
                    <BookOpen size={11} /> reading {new URL(t.results[0].url).hostname.replace(/^www\./, "")}
                  </span>
                ))}
              {msg.searching && <span className="shimmer px-1 py-1 text-[11.5px]">Searching the web…</span>}
            </div>
          )}

          {thinking && !msg.reasoning && !msg.searching && !judging && (
            <div className="flex items-center gap-3 py-1">
              <div className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <motion.span
                    key={i}
                    className="h-2 w-2 rounded-full bg-glow"
                    animate={{ y: [0, -6, 0], opacity: [0.4, 1, 0.4] }}
                    transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
                  />
                ))}
              </div>
              <span className="shimmer text-sm">{msg.council ? "The heads are debating…" : "Waking the heads…"}</span>
            </div>
          )}

          {!!msg.content && (
            <div className={clsx(streaming && "caret")}>
              <Markdown content={shown} msgId={msg.id} />
            </div>
          )}

          {!streaming && previewable && (
            <motion.button
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              whileHover={{ y: -2 }}
              onClick={() => showPreview(msg.id, msg.content)}
              className="group relative mt-4 flex w-full items-center gap-3 overflow-hidden rounded-2xl border border-glow/40 bg-gradient-to-r from-glow/15 via-glow-2/10 to-transparent p-3 text-left shadow-[0_0_30px_-12px_var(--glow)]"
            >
              <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/10 to-transparent transition duration-700 group-hover:translate-x-full" />
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-glow text-abyss-0 shadow-[0_0_20px_var(--glow)]">
                <Rocket size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-sm font-semibold text-ink">{guessTitle(msg.content)}</span>
                <span className="block text-xs text-ink-dim">
                  {previewOpenFor === msg.id ? "Running in the preview panel →" : "Tap to run it live · sandboxed · resize for phone or tablet"}
                </span>
              </span>
              <span className="rounded-full border border-glow/50 px-3 py-1 text-xs font-semibold text-glow">▶ Live preview</span>
            </motion.button>
          )}

          {!streaming && sources.length > 0 && (
            <div className="mt-4 border-t border-line pt-3">
              <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-faint">
                <Globe size={11} /> Sources
              </div>
              <div className="flex flex-wrap gap-1.5">
                {sources.slice(0, 8).map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    title={src.title}
                    className="group flex max-w-[240px] items-center gap-2 rounded-xl border border-line bg-white/[0.03] px-2.5 py-1.5 text-[11.5px] text-ink-dim transition hover:border-glow/40 hover:text-ink"
                  >
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-glow text-[9px] font-bold text-abyss-0">
                      {src.n}
                    </span>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={favicon(src.url)} alt="" className="h-3.5 w-3.5 rounded-sm" loading="lazy" />
                    <span className="truncate">{src.host}</span>
                  </a>
                ))}
              </div>
            </div>
          )}

          {msg.council?.phase === "done" && !streaming && !!msg.content && <DisagreementMap msg={msg} question={question} />}

          {!!msg.memories?.length && !streaming && <MemoryReceipt memories={msg.memories} />}

          {!!msg.dropped && !streaming && (
            <p className="mt-3 text-xs text-ink-faint">
              This chat is long, so Hydra answered without its oldest {msg.dropped === 1 ? "message" : `${msg.dropped} messages`}. Repeat anything important or start a new chat.
            </p>
          )}

          {msg.error && (
            <div className="mt-2 flex items-start gap-2 rounded-2xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger-soft">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>{msg.error}</span>
            </div>
          )}
        </motion.div>

        {!streaming && (
          <div className="mt-1.5 flex flex-wrap items-center gap-0.5">
            <Action onClick={copy} label="Copy">
              {copied ? <Check size={14} /> : <Copy size={14} />}
            </Action>
            {!!msg.content && (
              <Action
                onClick={() => (isSpeaking ? stopSpeaking() : void speak(msg.content, msg.id, personaId))}
                label={isSpeaking ? "Stop" : "Read aloud"}
                active={isSpeaking}
              >
                {isSpeaking ? <Square size={13} /> : <Volume2 size={14} />}
                <span className="hidden sm:inline">{isSpeaking ? "Stop" : "Listen"}</span>
              </Action>
            )}
            <Action onClick={onRegenerate} label="Regenerate">
              <RotateCcw size={14} />
            </Action>
            {onAskAll && (
              <Action onClick={onAskAll} label="Ask all three heads">
                <Swords size={14} className="text-violet-soft" />
                <span>Ask all three heads</span>
              </Action>
            )}
            {!!msg.content && (
              <span className="relative">
                <Action onClick={() => void doShare()} label="Share this answer" active={share.state === "copied" || share.state === "shared"}>
                  {share.state === "busy" ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : share.state === "copied" || share.state === "shared" ? (
                    <Check size={14} />
                  ) : (
                    <Share2 size={14} />
                  )}
                  <span className="hidden sm:inline">
                    {share.state === "copied" ? "Link copied!" : share.state === "shared" ? "Shared!" : "Share"}
                  </span>
                </Action>
                <AnimatePresence>
                  {(share.state === "copied" || share.state === "error") && (
                    <motion.span
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      role="status"
                      className={clsx(
                        "absolute bottom-full left-1/2 z-30 mb-1.5 w-max max-w-[240px] -translate-x-1/2 rounded-xl border px-2.5 py-1.5 text-[11px] shadow-xl",
                        share.state === "error" ? "border-danger/40 bg-abyss-1 text-danger-soft" : "border-glow/40 bg-abyss-1 text-[var(--glow-soft)]",
                      )}
                    >
                      {share.state === "error" ? share.error : "🔗 Public link copied: paste it anywhere"}
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>
            )}
            {!!msg.content && (
              <Action onClick={() => {
                if (useHydra.getState().chats.find((c) => c.private && c.messages.some((m) => m.id === msg.id)))
                  toast({ icon: "📄", title: "Saved outside the private chat", body: "Canvas documents are kept until you delete them." }, 6000);
                useCanvas.getState().show(createDoc(shown.replace(/ \[(\d+)\]\(([^)\s]+) "cite"\)/g, " ([$1]($2))"), question.slice(0, 80) || undefined));
              }} label="Edit in Canvas">
                <PanelRight size={14} />
                <span className="hidden sm:inline">Canvas</span>
              </Action>
            )}
            {msg.usage && (
              <span className="ml-1 flex items-center gap-2 rounded-full border border-line px-2.5 py-1 font-mono text-[10.5px] text-ink-faint">
                <span title="input tokens">↑{msg.usage.prompt}</span>
                <span title="output tokens">↓{msg.usage.completion}</span>
                {!!msg.usage.reasoning && <span title="thinking tokens" className="text-violet-soft">🧠{msg.usage.reasoning}</span>}
                {tps && <span className="text-glow/80">⚡{tps} t/s</span>}
              </span>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
}

export default memo(MessageItem);
