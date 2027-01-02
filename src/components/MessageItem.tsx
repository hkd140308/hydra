"use client";

import { memo, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, BookOpen, Brain, Check, ChevronDown, Copy, Globe, Loader2, PanelRight, Pencil, Play, RotateCcw, Search, Share2, Square, Volume2 } from "lucide-react";
import clsx from "clsx";
import Markdown from "./Markdown";
import CouncilPanel from "./CouncilPanel";
import DisagreementMap from "./DisagreementMap";
import { withCitations, favicon } from "@/lib/cite";
import { createShare, shareLink } from "@/lib/share";
import { guessTitle, isPreviewable, usePreview } from "@/lib/code";
import { useHydra, type Message } from "@/lib/store";
import { getHead, HEADS } from "@/lib/models";
import { getPersona } from "@/lib/personas";
import { HeadDots, PersonaMark } from "./HydraMark";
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
        "press tap flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm",
        active ? "bg-abyss-3 text-ink" : "text-ink-faint hover:bg-abyss-2 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

/** Three dots taking turns: the heads are working. */
export function Working() {
  return (
    <span aria-hidden className="flex gap-1">
      {HEADS.map((h, i) => (
        <span key={h.id} className="h-2 w-2 animate-pulse rounded-full" style={{ background: h.color, animationDelay: `${i * 180}ms`, animationDuration: "1.1s" }} />
      ))}
    </span>
  );
}

/** Which memories this answer was given. Shown so nothing about the user is used silently. */
function MemoryReceipt({ memories }: { memories: { id: string; text: string }[] }) {
  return (
    <details className="mt-3 text-sm text-ink-faint">
      <summary className="tap inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-lg py-1 hover:text-ink">
        <Brain size={13} /> Hydra was shown {memories.length} {memories.length === 1 ? "memory" : "memories"} for this
      </summary>
      <ul className="mt-1 space-y-1 pl-5 list-disc">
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

  const fresh = Date.now() - msg.createdAt < 10_000;

  if (msg.role === "user") {
    return (
      <motion.div
        initial={fresh ? { opacity: 0, y: 8 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
        className="group -mb-2 flex flex-col items-end sm:-mb-6"
      >
        {editing ? (
          <div className="w-full rounded-3xl border border-line bg-[var(--panel)] p-3">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={Math.min(8, draft.split("\n").length + 1)}
              className="w-full resize-none bg-transparent px-1 text-[17px] leading-relaxed text-ink outline-none"
              autoFocus
            />
            <div className="mt-2 flex justify-end gap-2">
              <button onClick={() => setEditing(false)} className="press rounded-xl px-3 py-2 text-sm text-ink-dim hover:bg-abyss-3/60">
                Cancel
              </button>
              <button
                onClick={() => {
                  setEditing(false);
                  if (draft.trim()) onEdit(draft.trim());
                }}
                className="press rounded-xl bg-glow px-3 py-2 text-sm font-semibold text-abyss-0"
              >
                Save & ask again
              </button>
            </div>
          </div>
        ) : (
          <div
            className="max-w-[85%] whitespace-pre-wrap break-words rounded-3xl bg-abyss-3 px-4 py-2.5 text-[17px] leading-relaxed text-ink"
          >
            {msg.content}
          </div>
        )}
        {!editing && (
          <div className="mt-1 flex gap-0.5 opacity-100 transition focus-within:opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
            <Action onClick={copy} label="Copy">
              {copied ? <Check size={16} /> : <Copy size={16} />}
            </Action>
            <Action
              onClick={() => {
                setDraft(msg.content);
                setEditing(true);
              }}
              label="Edit"
            >
              <Pencil size={16} />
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
    <div className="group min-w-0" style={{ ["--caret" as string]: msg.council ? undefined : head.color }}>
      <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px]">
        <PersonaMark persona={persona} size={20} />
        <span className="font-semibold text-ink">{persona.name}</span>
        {msg.headId && (
          <span className="flex items-center gap-1.5 text-sm" style={{ color: inkOf(head.color) }}>
            <span className="h-2 w-2 rounded-full" style={{ background: head.color }} />
            {msg.council ? `judged by ${head.name}` : head.name}
          </span>
        )}
        {!!msg.tools?.length && (
          <span className="flex items-center gap-1 text-sm text-ink-faint">
            <Globe size={13} /> searched the web
          </span>
        )}
      </div>

      {msg.council && <CouncilPanel council={msg.council} live={streaming} />}

      <div>
          {!!msg.reasoning && (
            <div className="mb-3">
              <button
                onClick={() => setShowThoughts((v) => !v)}
                aria-expanded={showThoughts}
                className="press hit -ml-2 flex items-center gap-2 rounded-lg px-2 py-1 text-sm text-ink-faint hover:bg-abyss-2 hover:text-ink"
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
                    transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="mt-1 max-h-60 overflow-y-auto whitespace-pre-wrap rounded-xl bg-abyss-2 px-4 py-3 text-sm leading-relaxed text-ink-dim">
                      {msg.reasoning}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {msg.council && streaming && !msg.content && (
            <div className="flex items-center gap-3 py-1">
              <span className="shimmer text-[15px]">
                {msg.council.phase === "judging" ? "The judge is weighing the answers…" : "Waiting for the heads to finish…"}
              </span>
            </div>
          )}

          {msg.council && !!msg.content && (
            <h3 className="mb-2 font-display text-xl font-semibold text-ink">The verdict</h3>
          )}

          {(searches.length > 0 || (msg.searching && reading.length > 0)) && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {searches.map((t) => (
                <span
                  key={"s" + t.index}
                  className="flex max-w-full items-center gap-1.5 rounded-lg bg-abyss-2 px-2.5 py-1 text-sm text-ink-dim"
                >
                  <Search size={11} className={clsx(msg.searching && "animate-pulse")} />
                  <span className="truncate">{t.query}</span>
                </span>
              ))}
              {msg.searching &&
                reading.map((t) => (
                  <span key={"o" + t.index} className="flex items-center gap-1.5 rounded-lg bg-abyss-2 px-2.5 py-1 text-sm text-ink-dim">
                    <BookOpen size={11} /> reading {new URL(t.results[0].url).hostname.replace(/^www\./, "")}
                  </span>
                ))}
              {msg.searching && <span className="shimmer px-1 py-1 text-sm">Searching the web…</span>}
            </div>
          )}

          {thinking && !msg.reasoning && !msg.searching && !judging && (
            <div className="flex items-center gap-3 py-1">
              <Working />
              <span className="shimmer text-[15px]">{msg.council ? "The heads are answering…" : "Thinking…"}</span>
            </div>
          )}

          {!!msg.content && (
            <div className={clsx(streaming && "caret")}>
              <Markdown content={shown} msgId={msg.id} />
            </div>
          )}

          {!streaming && previewable && (
            <button onClick={() => showPreview(msg.id, msg.content)} className="press mt-4 flex w-full items-center gap-3 rounded-2xl border border-line bg-[var(--panel)] p-3 text-left hover:border-ink-faint">
              <span className="min-w-0 flex-1 pl-1">
                <span className="block truncate text-[15px] font-semibold text-ink">{guessTitle(msg.content)}</span>
                <span className="block text-sm text-ink-faint">{previewOpenFor === msg.id ? "Open in the preview panel" : "Runs here, safely sandboxed"}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1.5 rounded-xl bg-glow px-3.5 py-2 text-sm font-semibold text-abyss-0">
                <Play size={13} fill="currentColor" /> Live preview
              </span>
            </button>
          )}

          {!streaming && sources.length > 0 && (
            <div className="mt-4 border-t border-line pt-3">
              <div className="mb-2 text-sm font-semibold text-ink">Sources</div>
              <div className="flex flex-wrap gap-1.5">
                {sources.slice(0, 8).map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    title={src.title}
                    className="press flex max-w-[240px] items-center gap-2 rounded-lg bg-abyss-2 px-2.5 py-1.5 text-sm text-ink-dim hover:bg-abyss-3 hover:text-ink"
                  >
                    <span className="tabular-nums text-ink-faint">{src.n}</span>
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
            <p className="mt-3 text-sm text-ink-faint">
              This chat is long, so Hydra answered without its oldest {msg.dropped === 1 ? "message" : `${msg.dropped} messages`}. Repeat anything important or start a new chat.
            </p>
          )}

          {msg.error && (
            <div className="mt-2 flex items-start gap-2 rounded-2xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger-soft">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>{msg.error}</span>
            </div>
          )}
      </div>

        {!streaming && (
          <div className="-ml-2 mt-2 flex flex-wrap items-center gap-0.5">
            <Action onClick={copy} label="Copy">
              {copied ? <Check size={16} /> : <Copy size={16} />}
            </Action>
            {!!msg.content && (
              <Action
                onClick={() => (isSpeaking ? stopSpeaking() : void speak(msg.content, msg.id, personaId))}
                label={isSpeaking ? "Stop" : "Read aloud"}
                active={isSpeaking}
              >
                {isSpeaking ? <Square size={14} /> : <Volume2 size={16} />}
                <span className="hidden sm:inline">{isSpeaking ? "Stop" : "Listen"}</span>
              </Action>
            )}
            <Action onClick={onRegenerate} label="Regenerate">
              <RotateCcw size={16} />
            </Action>
            {onAskAll && (
              <Action onClick={onAskAll} label="Ask all three heads">
                <HeadDots />
                <span>Ask all three heads</span>
              </Action>
            )}
            {!!msg.content && (
              <span className="relative">
                <Action onClick={() => void doShare()} label="Share this answer" active={share.state === "copied" || share.state === "shared"}>
                  {share.state === "busy" ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : share.state === "copied" || share.state === "shared" ? (
                    <Check size={16} />
                  ) : (
                    <Share2 size={16} />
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
                        "absolute bottom-full left-1/2 z-30 mb-1.5 w-max max-w-[240px] -translate-x-1/2 rounded-xl border px-2.5 py-1.5 text-sm shadow-pop",
                        share.state === "error" ? "border-danger/40 bg-abyss-1 text-danger-soft" : "border-glow/40 bg-abyss-1 text-[var(--glow-soft)]",
                      )}
                    >
                      {share.state === "error" ? share.error : "Public link copied: paste it anywhere"}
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
                <PanelRight size={16} />
                <span className="hidden sm:inline">Canvas</span>
              </Action>
            )}
            {msg.usage && (
              <span className="ml-auto pl-2 text-sm tabular-nums text-ink-faint" title={`${msg.usage.prompt} tokens read, ${msg.usage.completion} written${msg.usage.reasoning ? `, ${msg.usage.reasoning} of them thinking` : ""}`}>
                {(msg.usage.prompt + msg.usage.completion).toLocaleString()} tokens{tps ? ` · ${tps}/s` : ""}
              </span>
            )}
          </div>
        )}
    </div>
  );
}

export default memo(MessageItem);
