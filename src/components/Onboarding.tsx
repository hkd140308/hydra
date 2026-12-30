"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { BookOpenText, Brain, FlaskConical, MessageCircle, Workflow } from "lucide-react";
import { Btn } from "./lab/bits";
import { useHydra } from "@/lib/store";
import { useView, type View } from "@/lib/view";

const GOALS: { view: View; icon: typeof Brain; label: string; name: string; how: string }[] = [
  { view: "study", icon: BookOpenText, label: "Study for an exam", name: "Study Mode", how: "Add a PDF, photos of your notes, or just a topic. You get a summary, flashcards, a quiz and a mind map, then a day-by-day plan up to your exam." },
  { view: "research", icon: FlaskConical, label: "Get to the truth of something", name: "Research Lab", how: "Ask a question. Hydra collects claims from the web with the exact quote behind each one, and a second AI checks them." },
  { view: "workspace", icon: Workflow, label: "Get a piece of work done", name: "Workspace", how: "Describe a goal. Hydra shows you its plan first, then works through it step by step and puts the result in Canvas." },
  { view: "chat", icon: MessageCircle, label: "Just talk and explore", name: "Chat", how: "Type or speak in English, Hinglish or Hindi. For harder questions, three AI models answer and a judge weighs them up." },
];

/** Three short questions on the first visit: what you're here for, how that works, and memory. */
export default function Onboarding({ onDone }: { onDone: (tour: boolean) => void }) {
  const [goal, setGoal] = useState<(typeof GOALS)[number] | null>(null);
  const [step, setStep] = useState(0);
  const finish = (memory: boolean) => {
    useHydra.getState().setSettings({ onboarded: true, memoryOn: memory });
    if (goal) useView.getState().setView(goal.view);
    onDone(goal?.view === "chat");
  };
  return (
    <motion.div role="dialog" aria-modal="true" aria-label="Welcome to Hydra" className="fixed inset-0 z-[74] flex items-end justify-center bg-black/60 sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div initial={{ y: 24 }} animate={{ y: 0 }} transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }} className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-line bg-[var(--panel)] p-6 pb-[max(24px,env(safe-area-inset-bottom))] sm:rounded-3xl">
        <p className="mb-2 text-xs text-ink-faint">{step + 1} of 3</p>
        {step === 0 && (
          <>
            <h2 className="font-display text-xl font-semibold text-ink">What brings you here?</h2>
            <div className="mt-4 divide-y divide-line border-y border-line">
              {GOALS.map((g) => (
                <button key={g.view} onClick={() => (setGoal(g), setStep(1))} className="flex min-h-[56px] w-full items-center gap-3 px-1 text-left text-[15px] text-ink hover:bg-white/5">
                  <g.icon size={19} className="text-glow" /> {g.label}
                </button>
              ))}
            </div>
            <Btn kind="quiet" className="mt-3" onClick={() => finish(true)}>
              Skip
            </Btn>
          </>
        )}
        {step === 1 && goal && (
          <>
            <goal.icon size={28} className="text-glow" />
            <h2 className="mt-3 font-display text-xl font-semibold text-ink">{goal.name}</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-dim">{goal.how}</p>
            <div className="mt-6 flex gap-2">
              <Btn kind="main" onClick={() => setStep(2)}>
                Next
              </Btn>
              <Btn kind="quiet" onClick={() => setStep(0)}>
                Back
              </Btn>
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <Brain size={28} className="text-glow" />
            <h2 className="mt-3 font-display text-xl font-semibold text-ink">Should Hydra remember you?</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-dim">It can keep facts you mention, like your course or exam dates, to give better answers. You can see, correct and delete every one in Memory.</p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Btn kind="main" onClick={() => finish(true)}>
                Yes, remember
              </Btn>
              <Btn onClick={() => finish(false)}>No, start fresh each time</Btn>
            </div>
          </>
        )}
      </motion.div>
    </motion.div>
  );
}
