"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronLeft, ChevronRight, RotateCcw, Shuffle, X } from "lucide-react";
import clsx from "clsx";
import { useStudy, type Deck } from "@/lib/study";
import { sfx } from "@/lib/sfx";
import { earn } from "@/lib/progress";

export default function Flashcards({ deck }: { deck: Deck }) {
  const cards = deck.cards ?? [];
  const patch = useStudy((s) => s.patch);
  const [order, setOrder] = useState(() => cards.map((_, i) => i));
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [dir, setDir] = useState(1);
  const known = new Set(deck.known ?? []);
  const idx = order[pos] ?? 0;
  const card = cards[idx];

  useEffect(() => {
    setOrder(cards.map((_, i) => i));
    setPos(0);
    setFlipped(false);
  }, [cards.length, deck.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = useCallback(
    (d: number) => {
      setDir(d);
      setFlipped(false);
      setPos((p) => (p + d + order.length) % order.length);
    },
    [order.length],
  );

  const mark = (got: boolean) => {
    sfx(got ? "done" : "click");
    const k = new Set(known);
    if (got && !k.has(idx)) earn({ type: "mastered" });
    if (got) k.add(idx);
    else k.delete(idx);
    patch(deck.id, { known: [...k] });
    go(1);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "TEXTAREA" || (e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  if (!card) return null;
  const pct = Math.round((known.size / cards.length) * 100);

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-4 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/5">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-glow to-glow-2"
            animate={{ width: `${pct}%` }}
            style={{ boxShadow: "0 0 10px var(--glow)" }}
          />
        </div>
        <span className="font-mono text-xs text-ink-dim">
          {known.size}/{cards.length} mastered
        </span>
      </div>

      <div className="relative h-[300px] sm:h-[320px]" style={{ perspective: 1400 }}>
        <AnimatePresence mode="popLayout" custom={dir}>
          <motion.button
            key={pos}
            custom={dir}
            type="button"
            onClick={() => {
              sfx("click");
              setFlipped((f) => !f);
            }}
            initial={{ opacity: 0, x: dir * 80, rotate: dir * 4 }}
            animate={{ opacity: 1, x: 0, rotate: 0 }}
            exit={{ opacity: 0, x: -dir * 80, rotate: -dir * 4 }}
            transition={{ type: "spring", stiffness: 260, damping: 26 }}
            className="absolute inset-0 w-full cursor-pointer text-left"
            aria-label={flipped ? "Show question" : "Show answer"}
          >
            <motion.div
              className="relative h-full w-full"
              style={{ transformStyle: "preserve-3d" }}
              animate={{ rotateY: flipped ? 180 : 0 }}
              transition={{ type: "spring", stiffness: 180, damping: 22 }}
            >
              {/* front */}
              <div
                className="glass absolute inset-0 flex flex-col rounded-[28px] p-6 sm:p-8"
                style={{ backfaceVisibility: "hidden", boxShadow: "0 30px 80px -30px rgb(var(--glow-rgb)/0.45)" }}
              >
                <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.2em] text-ink-faint">
                  <span>Question {pos + 1} / {cards.length}</span>
                  {known.has(idx) && <span className="rounded-full bg-glow/15 px-2 py-0.5 text-glow">mastered</span>}
                </div>
                <div className="flex flex-1 items-center justify-center text-center font-display text-xl font-semibold leading-snug text-ink sm:text-2xl">
                  {card.front}
                </div>
                <div className="text-center text-xs text-ink-faint">Tap to flip · Space</div>
              </div>
              {/* back */}
              <div
                className="absolute inset-0 flex flex-col rounded-[28px] border border-glow/40 p-6 sm:p-8"
                style={{
                  backfaceVisibility: "hidden",
                  transform: "rotateY(180deg)",
                  background: "linear-gradient(145deg, rgb(var(--glow-rgb)/0.16), rgba(8,22,44,0.92) 55%, rgb(var(--glow-2-rgb)/0.18))",
                  boxShadow: "0 30px 80px -30px rgb(var(--glow-2-rgb)/0.55)",
                }}
              >
                <div className="text-[11px] uppercase tracking-[0.2em] text-glow">Answer</div>
                <div className="flex flex-1 items-center justify-center text-center text-[17px] leading-relaxed text-ink sm:text-lg">
                  {card.back}
                </div>
                <div className="text-center text-xs text-ink-faint">{card.front}</div>
              </div>
            </motion.div>
          </motion.button>
        </AnimatePresence>
      </div>

      <div className="mt-5 flex items-center justify-between gap-2">
        <button onClick={() => go(-1)} className="glass flex h-11 w-11 items-center justify-center rounded-full text-ink-dim hover:text-ink" aria-label="Previous card">
          <ChevronLeft size={18} />
        </button>
        <div className={clsx("flex flex-1 justify-center gap-2 transition", !flipped && "pointer-events-none opacity-40")}>
          <button
            onClick={() => mark(false)}
            className="flex items-center gap-1.5 rounded-full border border-[#fb923c]/40 bg-[#fb923c]/10 px-4 py-2.5 text-sm text-ember-soft hover:bg-[#fb923c]/20"
          >
            <X size={15} /> Still learning
          </button>
          <button
            onClick={() => mark(true)}
            className="flex items-center gap-1.5 rounded-full border border-glow/50 bg-glow/15 px-4 py-2.5 text-sm text-[var(--glow-soft)] hover:bg-glow/25"
          >
            <Check size={15} /> Got it
          </button>
        </div>
        <button onClick={() => go(1)} className="glass flex h-11 w-11 items-center justify-center rounded-full text-ink-dim hover:text-ink" aria-label="Next card">
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="mt-4 flex justify-center gap-2">
        <button
          onClick={() => {
            setOrder((o) => [...o].sort(() => Math.random() - 0.5));
            setPos(0);
            setFlipped(false);
          }}
          className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-ink-faint hover:bg-white/5 hover:text-ink"
        >
          <Shuffle size={13} /> Shuffle
        </button>
        <button
          onClick={() => patch(deck.id, { known: [] })}
          className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-ink-faint hover:bg-white/5 hover:text-ink"
        >
          <RotateCcw size={13} /> Reset progress
        </button>
      </div>
    </div>
  );
}
