"use client";

import { memo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Brain, Check, ChevronDown, Copy, Pencil, RotateCcw, Square, Volume2 } from "lucide-react";
import clsx from "clsx";
import Markdown from "./Markdown";
import type { Message } from "@/lib/store";
import { getHead } from "@/lib/models";
import { getPersona } from "@/lib/personas";
import { useLive } from "@/lib/live";
import { speak, stopSpeaking } from "@/lib/voice";

interface Props {
  msg: Message;
  personaId: string;
  streaming: boolean;
  onRegenerate: () => void;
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
        "flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs transition",
        active ? "bg-glow/15 text-glow" : "text-ink-faint hover:bg-white/5 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

function MessageItem({ msg, personaId, streaming, onRegenerate, onEdit }: Props) {
  const [copied, setCopied] = useState(false);
  const [showThoughts, setShowThoughts] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(msg.content);
  const speakingId = useLive((s) => s.speakingMsgId);
  const persona = getPersona(personaId);

  const copy = () => {
    void navigator.clipboard.writeText(msg.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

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
                className="rounded-xl bg-glow px-3 py-1.5 text-xs font-semibold text-abyss-0 shadow-[0_0_20px_rgba(62,242,224,0.5)]"
              >
                Save & ask again
              </button>
            </div>
          </div>
        ) : (
          <div
            className="max-w-[85%] whitespace-pre-wrap rounded-3xl rounded-br-lg border border-glow/25 px-4 py-3 text-[0.95rem] leading-relaxed text-ink shadow-[0_10px_40px_-15px_rgba(62,242,224,0.45)]"
            style={{ background: "linear-gradient(135deg, rgba(62,242,224,0.16), rgba(96,165,250,0.12) 60%, rgba(167,139,250,0.14))" }}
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
          style={{ background: persona.color, opacity: 0.45 }}
        />
        <div className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-abyss-2 text-lg">
          {persona.emoji}
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-display font-semibold tracking-wide" style={{ color: persona.color }}>
            {persona.name}
          </span>
          {msg.headId && (
            <span
              className="rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-[0.14em]"
              style={{ borderColor: head.color + "55", color: head.color }}
            >
              {head.name} head
            </span>
          )}
        </div>

        <div className="glass relative overflow-hidden rounded-3xl rounded-tl-lg px-4 py-3.5 sm:px-5">
          <div
            className="pointer-events-none absolute -top-24 right-0 h-48 w-48 rounded-full opacity-20 blur-3xl"
            style={{ background: persona.color }}
          />

          {!!msg.reasoning && (
            <div className="mb-3">
              <button
                onClick={() => setShowThoughts((v) => !v)}
                className="flex items-center gap-2 rounded-full border border-glow-2/30 bg-glow-2/10 px-3 py-1 text-xs text-[#cbb8ff] transition hover:bg-glow-2/20"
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
                    <div className="mt-2 max-h-60 overflow-y-auto whitespace-pre-wrap rounded-2xl border-l-2 border-glow-2/50 bg-glow-2/5 px-3 py-2 font-mono text-[12px] leading-relaxed text-[#b9a8e8]">
                      {msg.reasoning}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {thinking && !msg.reasoning && (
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
              <span className="shimmer text-sm">Waking the heads…</span>
            </div>
          )}

          {!!msg.content && (
            <div className={clsx(streaming && "caret")}>
              <Markdown content={msg.content} />
            </div>
          )}

          {msg.error && (
            <div className="mt-2 flex items-start gap-2 rounded-2xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-[#ffc2cc]">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>{msg.error}</span>
            </div>
          )}
        </div>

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
            {msg.usage && (
              <span className="ml-1 flex items-center gap-2 rounded-full border border-line px-2.5 py-1 font-mono text-[10.5px] text-ink-faint">
                <span title="input tokens">↑{msg.usage.prompt}</span>
                <span title="output tokens">↓{msg.usage.completion}</span>
                {!!msg.usage.reasoning && <span title="thinking tokens" className="text-[#b9a8e8]">🧠{msg.usage.reasoning}</span>}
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
