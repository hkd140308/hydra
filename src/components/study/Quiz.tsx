"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, RotateCcw, Trophy, X } from "lucide-react";
import clsx from "clsx";
import { useStudy, type Deck } from "@/lib/study";
import { sfx } from "@/lib/sfx";
import { earn } from "@/lib/progress";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

function verdict(pct: number) {
  if (pct === 100) return { title: "Flawless. Legendary diver! 🐉", color: "var(--glow-2)" };
  if (pct >= 80) return { title: "Excellent work! 🌊", color: "var(--glow)" };
  if (pct >= 60) return { title: "Good. A little more practice 💪", color: "var(--glow-3)" };
  if (pct >= 40) return { title: "Getting there, review the summary 📖", color: "#facc15" };
  return { title: "Let's dive back into the notes 🔁", color: "#fb923c" };
}

export default function Quiz({ deck }: { deck: Deck }) {
  const questions = useMemo(() => deck.questions ?? [], [deck.questions]);
  const patch = useStudy((s) => s.patch);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const finished = answers.length === questions.length && questions.length > 0;
  const q = questions[i];
  const score = answers.filter((a, k) => a === questions[k]?.answer).length;
  const pct = questions.length ? Math.round((score / questions.length) * 100) : 0;

  useEffect(() => {
    setI(0);
    setPicked(null);
    setAnswers([]);
  }, [deck.id, questions]);

  useEffect(() => {
    if (finished && (deck.bestScore ?? -1) < pct) patch(deck.id, { bestScore: pct });
    if (finished) earn({ type: "quiz", pct });
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (k: number) => {
    if (picked !== null) return;
    setPicked(k);
    sfx(k === q.answer ? "done" : "error");
    if (k === q.answer) earn({ type: "correct" });
  };
  const next = () => {
    setAnswers((a) => [...a, picked!]);
    setPicked(null);
    setI((n) => Math.min(n + 1, questions.length - 1));
  };
  const restart = () => {
    setI(0);
    setPicked(null);
    setAnswers([]);
  };

  if (!questions.length) return null;

  if (finished) {
    const v = verdict(pct);
    const R = 54;
    const C = 2 * Math.PI * R;
    return (
      <div className="mx-auto max-w-xl">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-[28px] p-6 text-center sm:p-8">
          <div className="relative mx-auto h-36 w-36">
            <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
              <circle cx="64" cy="64" r={R} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="10" />
              <motion.circle
                cx="64"
                cy="64"
                r={R}
                fill="none"
                stroke={v.color}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={C}
                initial={{ strokeDashoffset: C }}
                animate={{ strokeDashoffset: C * (1 - pct / 100) }}
                transition={{ duration: 1.2, ease: "easeOut" }}
                style={{ filter: `drop-shadow(0 0 8px ${v.color})` }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="font-display text-3xl font-bold text-ink">{pct}%</div>
              <div className="text-xs text-ink-faint">
                {score}/{questions.length} correct
              </div>
            </div>
          </div>
          <div className="mt-4 font-display text-xl font-semibold" style={{ color: v.color }}>
            {v.title}
          </div>
          <div className="mt-1 flex items-center justify-center gap-1.5 text-xs text-ink-faint">
            <Trophy size={13} className="text-gold" /> Best score: {Math.max(deck.bestScore ?? 0, pct)}%
          </div>
          <button
            onClick={restart}
            className="mx-auto mt-5 flex items-center gap-2 rounded-full bg-gradient-to-r from-glow to-[var(--sky)] px-5 py-2.5 text-sm font-semibold text-abyss-0 shadow-[0_0_30px_-6px_rgb(var(--glow-rgb)/0.7)]"
          >
            <RotateCcw size={15} /> Try again
          </button>
        </motion.div>

        {score < questions.length && (
          <div className="mt-5 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-faint">Review your mistakes</div>
            {questions.map((qq, k) =>
              answers[k] === qq.answer ? null : (
                <div key={k} className="rounded-2xl border border-line bg-white/[0.02] p-4 text-sm">
                  <div className="font-medium text-ink">{qq.question}</div>
                  <div className="mt-2 flex items-start gap-2 text-danger-soft">
                    <X size={14} className="mt-0.5 shrink-0" /> You chose: {qq.options[answers[k]]}
                  </div>
                  <div className="mt-1 flex items-start gap-2 text-[var(--glow-soft)]">
                    <Check size={14} className="mt-0.5 shrink-0" /> Correct: {qq.options[qq.answer]}
                  </div>
                  {qq.explanation && <div className="mt-2 text-xs leading-relaxed text-ink-dim">{qq.explanation}</div>}
                </div>
              ),
            )}
          </div>
        )}
      </div>
    );
  }

  const answered = picked !== null;
  const correct = answered && picked === q.answer;
  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-4 flex items-center gap-1.5">
        {questions.map((_, k) => (
          <div
            key={k}
            className={clsx(
              "h-1.5 flex-1 rounded-full transition",
              k < answers.length ? (answers[k] === questions[k].answer ? "bg-glow" : "bg-[#fb7185]") : k === i ? "bg-white/40" : "bg-white/8",
            )}
          />
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={i} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}>
          <div className="text-[11px] uppercase tracking-[0.2em] text-ink-faint">
            Question {i + 1} of {questions.length} · {deck.difficulty}
          </div>
          <div className="mt-2 font-display text-lg font-semibold leading-snug text-ink sm:text-xl">{q.question}</div>
          <div className="mt-5 space-y-2.5">
            {q.options.map((o, k) => {
              const isRight = answered && k === q.answer;
              const isWrong = answered && k === picked && !correct;
              return (
                <motion.button
                  key={k}
                  whileTap={{ scale: answered ? 1 : 0.98 }}
                  animate={isWrong ? { x: [0, -8, 8, -5, 5, 0] } : {}}
                  onClick={() => pick(k)}
                  disabled={answered}
                  className={clsx(
                    "flex w-full items-center gap-3 rounded-2xl border px-4 py-3.5 text-left text-[15px] transition",
                    isRight
                      ? "border-glow/70 bg-glow/15 text-ink shadow-[0_0_24px_-8px_var(--glow)]"
                      : isWrong
                        ? "border-[#fb7185]/60 bg-[#fb7185]/10 text-ink"
                        : answered
                          ? "border-line bg-white/[0.02] text-ink-faint"
                          : "border-line bg-white/[0.03] text-ink hover:border-glow/40 hover:bg-white/[0.06]",
                  )}
                >
                  <span
                    className={clsx(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold",
                      isRight ? "bg-glow text-abyss-0" : isWrong ? "bg-[#fb7185] text-abyss-0" : "bg-white/8 text-ink-dim",
                    )}
                  >
                    {isRight ? <Check size={14} /> : isWrong ? <X size={14} /> : LETTERS[k]}
                  </span>
                  {o}
                </motion.button>
              );
            })}
          </div>
          <AnimatePresence>
            {answered && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-4">
                <div
                  className={clsx(
                    "rounded-2xl border px-4 py-3 text-sm leading-relaxed",
                    correct ? "border-glow/30 bg-glow/10 text-[var(--glow-soft)]" : "border-[#fb7185]/30 bg-[#fb7185]/10 text-danger-soft",
                  )}
                >
                  <span className="font-semibold">{correct ? "Correct! " : "Not quite. "}</span>
                  {q.explanation}
                </div>
                <button
                  onClick={next}
                  className="ml-auto mt-3 flex items-center gap-2 rounded-full bg-gradient-to-r from-glow to-[var(--sky)] px-5 py-2.5 text-sm font-semibold text-abyss-0"
                >
                  {i + 1 === questions.length ? "See results" : "Next question"} <ArrowRight size={15} />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
