"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { sfx } from "@/lib/sfx";

interface Step {
  target: string; // data-tour id
  title: string;
  body: string;
  /** shown instead when the target isn't on screen (e.g. hidden in the phone menu) */
  fallback?: string;
}

const STEPS: Step[] = [
  {
    target: "composer",
    title: "Ask anything 🐉",
    body: "Type here, or tap the 🎤 mic to talk. Hydra replies in English, Hinglish or हिन्दी. Pick the language in the top bar, or in the menu on a phone.",
  },
  {
    target: "web",
    title: "Live web search 🌐",
    body: "Hydra searches the web automatically whenever a question needs current info (news, weather, scores, prices) and shows numbered sources. Leave it on Auto; tap only to turn search off.",
  },
  {
    target: "council",
    title: "Council Mode ⚔️",
    body: "On Auto, Hydra calls all three heads by itself for comparisons, decisions and tricky questions. They race live, then a judge merges the best answer. Tap to use all three every time, or turn it off. You can also tap “Ask all three heads” under an answer for a second opinion.",
  },
  {
    target: "call",
    title: "Live voice call 📞",
    body: "Tap Call to talk to Hydra hands-free, like a phone call. Just speak, pause, and Hydra answers out loud. Interrupt any time.",
  },
  {
    target: "persona",
    title: "Personas 🎭",
    body: "Switch between Hydra, The Professor, The Coder, The Roaster and The Sage. Each has its own style and voice.",
  },
  {
    target: "head",
    title: "Choose a head 🧠",
    body: "Pick which AI model answers: Leviathan thinks deepest, Viper is fastest, Sprite is light. Auto-switch keeps you going if one is busy.",
  },
  {
    target: "pillars",
    title: "Research, Workspace, Memory 🧭",
    body: "Research Lab gives reports with a quote behind every claim. Workspace plans and does longer jobs with your approval. Memory shows everything Hydra knows about you.",
    fallback: "Use the bar at the bottom: Research gives reports with a quote behind every claim, Workspace plans and does longer jobs, and Memory shows everything Hydra knows about you.",
  },
  {
    target: "study",
    title: "Study Mode 📚",
    body: "Drop a PDF or photos of your notes and get a summary, flashcards, a quiz and a mind map in seconds.",
    fallback: "Open the ☰ menu and tap Study Mode: drop a PDF or photos of your notes and get a summary, flashcards, a quiz and a mind map.",
  },
  {
    target: "tokens",
    title: "Token Reactor ⚡",
    body: "Watch every reply live: speed, memory used, thinking tokens and your free quota. Tap any ⓘ for a plain-English explanation.",
    fallback: "Open the menu and tap the gauge to watch every reply live: speed, memory used, thinking tokens and your free quota.",
  },
  {
    target: "account",
    title: "Your chats, everywhere ☁️",
    body: "Sign in with Google or email to sync chats, study packs and settings across your phone and laptop. Or keep going as a guest.",
    fallback: "Open the ☰ menu and sign in with Google or email to sync chats and study packs across your devices.",
  },
];

function findTarget(id: string): DOMRect | null {
  const els = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`));
  for (const el of els) {
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (r.width > 0 && r.height > 0 && style.visibility !== "hidden" && r.bottom > 0 && r.top < window.innerHeight) return r;
  }
  return null;
}

export default function Tour({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [vw, setVw] = useState(0);
  const [vh, setVh] = useState(0);
  const step = STEPS[i];

  const measure = useCallback(() => {
    setVw(window.innerWidth);
    setVh(window.innerHeight);
    setRect(findTarget(step.target));
  }, [step.target]);

  useLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    const id = setInterval(measure, 400); // follow layout changes (animations, resizes)
    window.addEventListener("resize", measure);
    return () => {
      clearInterval(id);
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  const finish = useCallback(() => {
    sfx("done");
    onDone();
  }, [onDone]);

  const next = useCallback(() => {
    sfx("click");
    if (i === STEPS.length - 1) finish();
    else setI(i + 1);
  }, [i, finish]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      else if (e.key === "ArrowRight" || e.key === "Enter") next();
      else if (e.key === "ArrowLeft") setI((n) => Math.max(0, n - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, finish]);

  const PAD = 8;
  const CARD_W = Math.min(340, vw - 24);
  // Card placement: below the target if there's room, otherwise above; centred if no target.
  let cardStyle: React.CSSProperties = { left: (vw - CARD_W) / 2, top: vh / 2 - 110, width: CARD_W };
  if (rect) {
    const CARD_H = 230;
    const gap = PAD + 14;
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - CARD_W / 2), vw - CARD_W - 12);
    const midTop = Math.min(Math.max(12, rect.top + rect.height / 2 - CARD_H / 2), vh - CARD_H - 12);
    if (rect.bottom + gap + CARD_H < vh) cardStyle = { left, top: rect.bottom + gap, width: CARD_W };
    else if (rect.top - gap - CARD_H > 0) cardStyle = { left, bottom: vh - rect.top + gap, width: CARD_W };
    // tall targets (side panels): sit beside them
    else if (rect.left - gap - CARD_W > 0) cardStyle = { left: rect.left - gap - CARD_W, top: midTop, width: CARD_W };
    else if (rect.right + gap + CARD_W < vw) cardStyle = { left: rect.right + gap, top: midTop, width: CARD_W };
    else cardStyle = { left: (vw - CARD_W) / 2, bottom: 16, width: CARD_W };
  }
  const text = !rect && step.fallback ? step.fallback : step.body;

  return (
    <div className="fixed inset-0 z-[75]" role="dialog" aria-modal="true" aria-label="Hydra tour">
      {/* Spotlight: a hole in the dark overlay around the highlighted element */}
      <motion.div
        className="pointer-events-none absolute rounded-2xl"
        initial={false}
        animate={
          rect
            ? { left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2, opacity: 1 }
            : { left: vw / 2, top: vh / 2, width: 0, height: 0, opacity: 1 }
        }
        transition={{ type: "spring", stiffness: 180, damping: 26 }}
        style={{
          boxShadow: "0 0 0 9999px rgba(1,4,11,0.78), 0 0 0 2px rgb(var(--glow-rgb)/0.9), 0 0 40px 6px rgb(var(--glow-rgb)/0.45)",
        }}
      />
      {/* clicks outside the card do nothing (prevents accidental actions mid-tour) */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />

      <AnimatePresence mode="wait">
        <motion.div
          key={i}
          initial={{ opacity: 0, y: 10, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.98 }}
          transition={{ duration: 0.22 }}
          className="absolute rounded-3xl border border-glow/40 bg-abyss-1 p-5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9),0_0_50px_-15px_rgb(var(--glow-rgb)/0.6)]"
          style={cardStyle}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.25em] text-glow">
              Tour · {i + 1} of {STEPS.length}
            </div>
            <button onClick={finish} className="-mr-1 -mt-1 rounded-lg p-1 text-ink-faint hover:bg-white/5 hover:text-ink" aria-label="Skip tour">
              <X size={15} />
            </button>
          </div>
          <div className="mt-2 font-display text-lg font-semibold text-ink">{step.title}</div>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-dim">{text}</p>
          <div className="mt-4 flex items-center gap-2">
            <div className="flex flex-1 gap-1">
              {STEPS.map((_, k) => (
                <span key={k} className={`h-1.5 rounded-full transition-all ${k === i ? "w-5 bg-glow" : "w-1.5 bg-white/15"}`} />
              ))}
            </div>
            {i > 0 && (
              <button
                onClick={() => setI(i - 1)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-line text-ink-dim hover:text-ink"
                aria-label="Previous"
              >
                <ArrowLeft size={15} />
              </button>
            )}
            <button
              onClick={next}
              className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-glow to-[var(--sky)] px-4 py-2 text-sm font-semibold text-abyss-0 shadow-[0_0_24px_-6px_rgb(var(--glow-rgb)/0.8)]"
            >
              {i === STEPS.length - 1 ? "Start diving" : "Next"}
              {i < STEPS.length - 1 && <ArrowRight size={15} />}
            </button>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
