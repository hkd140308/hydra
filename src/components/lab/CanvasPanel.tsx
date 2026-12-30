"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, Copy, Download, Eye, History, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import clsx from "clsx";
import Markdown from "../Markdown";
import { ago, Btn, Grow, headName, Problem } from "./bits";
import { createDoc, download, fileName, labCall, removeWithUndo, saveDoc, sections, useCanvas, useLab, type Doc } from "@/lib/lab";
import { toast } from "@/lib/toast";

/** Documents beside the conversation: write by hand, or ask Hydra to change one section at a time. */
export default function CanvasPanel() {
  const { open, docId, show, close } = useCanvas();
  const items = useLab((s) => s.items);
  const docs = items.filter((i): i is Doc => i.kind === "doc");
  const doc = docs.find((d) => d.id === docId);

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !["TEXTAREA", "INPUT"].includes(document.activeElement?.tagName ?? "") && close();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, close]);

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          aria-label="Canvas"
          initial={{ x: "102%" }}
          animate={{ x: 0 }}
          exit={{ x: "102%" }}
          transition={{ type: "spring", stiffness: 380, damping: 38 }}
          className="fixed inset-0 z-[62] flex flex-col border-line bg-[var(--panel)] pt-[env(safe-area-inset-top)] lg:left-auto lg:w-[min(720px,50vw)] lg:border-l lg:shadow-[-30px_0_60px_-40px_rgba(0,0,0,0.6)]"
        >
          {doc ? (
            <Editor key={doc.id} doc={doc} />
          ) : (
            <>
              <div className="flex items-center gap-2 border-b border-line px-4 py-3">
                <h2 className="flex-1 font-display text-lg font-semibold text-ink">Canvas</h2>
                <Btn kind="main" onClick={() => show(createDoc("# Untitled\n\n"))}>
                  <Plus size={15} /> New document
                </Btn>
                <Btn kind="quiet" className="!px-2" aria-label="Close Canvas" onClick={close}>
                  <X size={18} />
                </Btn>
              </div>
              <div className="flex-1 overflow-y-auto px-4 pb-8">
                {docs.length === 0 ? (
                  <p className="mx-auto mt-16 max-w-sm text-center text-[15px] leading-relaxed text-ink-dim">Reports, plans and answers you want to keep working on live here. Start one, or press Canvas under any answer.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {docs.map((d) => (
                      <li key={d.id} className="flex items-center">
                        <button onClick={() => show(d.id)} className="min-w-0 flex-1 rounded-lg px-1 py-3 text-left hover:bg-white/5">
                          <span className="block truncate text-[15px] text-ink">{d.title}</span>
                          <span className="text-xs text-ink-faint">{ago(d.updatedAt)}</span>
                        </button>
                        <Btn kind="danger" aria-label={`Delete ${d.title}`} onClick={() => removeWithUndo(d, toast)}>
                          <Trash2 size={15} />
                        </Btn>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

type Tab = "read" | "write" | "history";

function Editor({ doc }: { doc: Doc }) {
  const { show, close } = useCanvas();
  const [tab, setTab] = useState<Tab>(doc.content.trim().length > 14 ? "read" : "write");
  const [draft, setDraft] = useState(doc.content);
  const [copied, setCopied] = useState(false);
  const latest = useRef(draft);
  latest.current = draft;

  // Text changed elsewhere (a restore, an AI edit, another device) replaces the draft.
  useEffect(() => setDraft(doc.content), [doc.content]);
  // Typing is saved when you leave the editor in any way, as one version rather than one per key.
  const commit = () => saveDoc(doc.id, latest.current, "Your edit");
  useEffect(() => {
    if (tab !== "write") return;
    const save = () => saveDoc(doc.id, latest.current, "Your edit");
    const idle = setInterval(() => useLab.getState().patch<Doc>(doc.id, (d) => (d.content === latest.current ? {} : { content: latest.current, versions: d.versions[0]?.note === "Before typing" ? d.versions : [{ at: Date.now(), content: d.content, note: "Before typing" }, ...d.versions].slice(0, 20) })), 4000);
    window.addEventListener("pagehide", save);
    return () => {
      clearInterval(idle);
      window.removeEventListener("pagehide", save);
      save();
    };
  }, [tab, doc.id]);

  const go = (t: Tab) => {
    if (tab === "write") commit();
    setTab(t);
  };

  return (
    <>
      <div className="flex items-center gap-1 border-b border-line px-2 py-2 sm:px-3">
        <Btn kind="quiet" className="!px-2" aria-label="All documents" onClick={() => show(null)}>
          <ArrowLeft size={17} />
        </Btn>
        <input
          value={doc.title}
          onChange={(e) => useLab.getState().patch<Doc>(doc.id, { title: e.target.value.slice(0, 90) })}
          aria-label="Document title"
          className="min-w-0 flex-1 rounded-lg bg-transparent px-1 py-1.5 text-[16px] font-semibold text-ink"
        />
        <Btn kind="quiet" className="!px-2" aria-label="Copy as Markdown" title="Copy as Markdown" onClick={() => (void navigator.clipboard.writeText(draft), setCopied(true), setTimeout(() => setCopied(false), 1400))}>
          {copied ? <Check size={16} /> : <Copy size={16} />}
        </Btn>
        <Btn kind="quiet" className="!px-2" aria-label="Download" title="Download as Markdown" onClick={() => download(fileName(doc.title), draft)}>
          <Download size={16} />
        </Btn>
        <Btn kind="quiet" className="!px-2" aria-label="Close Canvas" onClick={close}>
          <X size={18} />
        </Btn>
      </div>
      <div className="flex gap-1 border-b border-line px-3 py-1.5" role="tablist">
        {(
          [
            ["read", Eye, "Read and ask"],
            ["write", Pencil, "Write"],
            ["history", History, "Versions"],
          ] as const
        ).map(([id, Icon, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => go(id)} className={clsx("tap flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm", tab === id ? "bg-glow/15 font-semibold text-glow" : "text-ink-dim hover:text-ink")}>
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {tab === "write" ? (
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Document text in Markdown" spellCheck className="block h-full w-full resize-none bg-transparent px-5 py-5 font-mono text-[16px] leading-relaxed text-ink focus:outline-none sm:text-[14px]" />
        ) : tab === "history" ? (
          <Versions doc={doc} />
        ) : (
          <Reader doc={doc} />
        )}
      </div>
    </>
  );
}

function Reader({ doc }: { doc: Doc }) {
  const parts = sections(doc.content);
  const [target, setTarget] = useState<number | null>(null);
  const [ask, setAsk] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offer, setOffer] = useState<{ i: number; before: string; text: string; head: string; instruction: string } | null>(null);

  const run = async (i: number) => {
    setBusy(true);
    setError(null);
    const part = parts[i].text;
    try {
      const { data, head } = await labCall<{ text: string }>("revise", { title: doc.title, part, instruction: ask });
      setOffer({ i, before: part, text: data.text, head, instruction: ask });
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work");
    } finally {
      setBusy(false);
    }
  };
  const accept = () => {
    if (!offer) return;
    // The document may have changed while Hydra was writing: only replace the exact part it was given.
    if (parts[offer.i]?.text !== offer.before) return setError("That section changed in the meantime. Ask again.");
    const tail = /\s*$/.exec(offer.before)![0] || "\n";
    saveDoc(doc.id, parts.map((p, k) => (k === offer.i ? offer.text.trimEnd() + tail : p.text)).join(""), `Before: ${offer.instruction.slice(0, 60)}`);
    setOffer(null);
    setTarget(null);
    setAsk("");
  };

  return (
    <div className="px-5 py-5 sm:px-7">
      {parts.map((p, i) => (
        <section key={i} className={clsx("group -mx-3 rounded-2xl px-3 py-1", target === i && "bg-glow/5")}>
          {offer?.i === i ? (
            <div className="my-2">
              <p className="mb-1 text-xs font-semibold text-glow">{headName(offer.head)} suggests</p>
              <div className="rounded-2xl border border-glow/50 p-4">
                <Markdown content={offer.text} />
              </div>
              <details className="mt-2 text-sm text-ink-dim">
                <summary className="tap inline-flex cursor-pointer items-center">Compare with the current text</summary>
                <div className="mt-1 opacity-70">
                  <Markdown content={offer.before} />
                </div>
              </details>
              <div className="mt-2 flex gap-2">
                <Btn kind="main" onClick={accept}>
                  <Check size={15} /> Use this
                </Btn>
                <Btn onClick={() => setOffer(null)}>Keep mine</Btn>
              </div>
            </div>
          ) : (
            <Markdown content={p.text} />
          )}
          {!offer &&
            (target === i ? (
              <form
                className="my-3 flex items-start gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (ask.trim()) void run(i);
                }}
              >
                <Grow value={ask} onChange={setAsk} autoFocus maxLength={600} disabled={busy} aria-label={`Change the section ${p.heading}`} placeholder="How should this section change?" onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && (e.preventDefault(), ask.trim() && void run(i))} />
                <Btn kind="main" type="submit" busy={busy} disabled={!ask.trim()}>
                  Ask
                </Btn>
                <Btn kind="quiet" className="!px-2" aria-label="Cancel" disabled={busy} onClick={() => setTarget(null)}>
                  <X size={16} />
                </Btn>
              </form>
            ) : (
              <button onClick={() => (setTarget(i), setError(null))} className="tap mb-1 flex items-center gap-1.5 text-xs text-ink-faint hover:text-glow [@media(pointer:fine)]:opacity-0 [@media(pointer:fine)]:focus-visible:opacity-100 [@media(pointer:fine)]:group-hover:opacity-100">
                <Sparkles size={13} /> Change this section
              </button>
            ))}
        </section>
      ))}
      {error && <Problem>{error}</Problem>}
    </div>
  );
}

function Versions({ doc }: { doc: Doc }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!doc.versions.length) return <p className="px-6 py-10 text-center text-[15px] text-ink-dim">No earlier versions yet. Every change you make or accept keeps the text it replaced.</p>;
  return (
    <ul className="divide-y divide-line px-5">
      {doc.versions.map((v, i) => (
        <li key={i} className="py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-ink">{v.note}</span>
              <span className="text-xs text-ink-faint">{new Date(v.at).toLocaleString()}</span>
            </span>
            <Btn kind="quiet" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
              {open === i ? "Hide" : "Look"}
            </Btn>
            <Btn onClick={() => saveDoc(doc.id, v.content, "Before restoring")}>Restore</Btn>
          </div>
          {open === i && (
            <div className="mt-3 rounded-2xl border border-line p-4">
              <Markdown content={v.content} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
