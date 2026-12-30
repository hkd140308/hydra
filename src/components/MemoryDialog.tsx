"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Brain, Plus, Trash2, X } from "lucide-react";
import clsx from "clsx";
import { useHydra } from "@/lib/store";
import { addMemory, forgetAllMemories, removeMemory } from "@/lib/memory";
import HudCorners from "./fx/HudCorners";

const NONE: never[] = [];

/** See, add and forget what Hydra remembers about you. */
export default function MemoryDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const memories = (useHydra((s) => s.settings.memories) ?? NONE);
  const on = useHydra((s) => s.settings.memoryOn !== false);
  const setSettings = useHydra((s) => s.setSettings);
  const [draft, setDraft] = useState("");

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 backdrop-blur-md sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Hydra's memory"
            onClick={(e) => e.stopPropagation()}
            initial={{ y: 40, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 40, opacity: 0, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
            className="glass-strong relative max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-[32px] p-5 sm:rounded-[32px] sm:p-7"
          >
            <HudCorners size={16} inset={-2} />
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <motion.span animate={{ scale: [1, 1.08, 1] }} transition={{ duration: 2.4, repeat: Infinity }} className="flex h-11 w-11 items-center justify-center rounded-2xl bg-glow-2/20 text-violet-soft shadow-[0_0_24px_-6px_var(--glow-2)]">
                  <Brain size={22} />
                </motion.span>
                <div>
                  <div className="font-display text-xl font-semibold text-ink">Hydra&apos;s memory</div>
                  <div className="text-xs text-ink-faint">Facts Hydra keeps about you across every chat</div>
                </div>
              </div>
              <button onClick={onClose} className="rounded-xl p-2 text-ink-dim hover:bg-white/5" aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <button onClick={() => setSettings({ memoryOn: !on })} aria-pressed={on} className="mb-4 flex w-full items-center gap-3 rounded-2xl border border-line bg-white/[0.02] p-3 text-left">
              <span className="flex-1">
                <span className="block text-sm text-ink">Remember things about me</span>
                <span className="block text-xs text-ink-faint">Hydra notices facts like your name, course or exam dates. Say &quot;remember that…&quot; to add one.</span>
              </span>
              <span className={clsx("relative h-6 w-11 shrink-0 rounded-full transition", on ? "bg-glow shadow-[0_0_14px_var(--glow)]" : "bg-white/10")}>
                <span className={clsx("absolute top-1 h-4 w-4 rounded-full bg-[#fff] transition-all", on ? "left-6" : "left-1")} />
              </span>
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                addMemory(draft);
                setDraft("");
              }}
              className="mb-3 flex gap-2"
            >
              <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={160} placeholder="Add something, e.g. My exam is on 15 Dec" className="flex-1 rounded-xl border border-line bg-white/[0.03] px-3 py-2.5 text-[16px] text-ink outline-none focus:border-glow/50 sm:text-sm" />
              <button disabled={!draft.trim()} className="flex items-center gap-1 rounded-xl bg-glow px-3 text-sm font-semibold text-abyss-0 disabled:opacity-40">
                <Plus size={16} /> Add
              </button>
            </form>

            {memories.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-ink-faint">
                Nothing yet. Tell Hydra about yourself, e.g. <span className="text-ink-dim">&quot;I&apos;m a 2nd-year CSE student and my DSA exam is on Monday&quot;</span>.
              </div>
            ) : (
              <ul className="space-y-1.5">
                <AnimatePresence initial={false}>
                  {[...memories].reverse().map((m) => (
                    <motion.li key={m.id} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 30, height: 0 }} className="group flex items-center gap-3 rounded-xl border border-line bg-white/[0.025] px-3 py-2.5">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-glow-2 shadow-[0_0_8px_var(--glow-2)]" />
                      <span className="flex-1 text-sm text-ink">{m.text}</span>
                      <button onClick={() => removeMemory(m.id)} className="rounded-lg p-1.5 text-ink-faint transition hover:bg-danger/15 hover:text-danger" aria-label={`Forget: ${m.text}`}>
                        <Trash2 size={14} />
                      </button>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}
            {memories.length > 0 && (
              <button onClick={() => confirm("Forget everything Hydra remembers about you?") && forgetAllMemories()} className="mt-4 text-xs text-ink-faint hover:text-danger">
                Forget everything
              </button>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
