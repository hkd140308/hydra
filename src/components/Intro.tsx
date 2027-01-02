"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import { Volume2 } from "lucide-react";
import { HEADS } from "@/lib/models";
import { inkOf } from "@/lib/theme";
import { playWelcome } from "@/lib/music";

const HydraOrb = dynamic(() => import("./HydraOrb"), { ssr: false });

/** The front door: Hydra grows its three heads, and you choose sound or silence (browsers only allow sound after a click). */
export default function Intro({ returning, onEnter }: { returning: boolean; onEnter: (withSound: boolean) => void }) {
  const [ready, setReady] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const first = useRef<HTMLDivElement>(null);
  useEffect(() => first.current?.focus({ preventScroll: true }), []);

  const enter = (withSound: boolean) => {
    if (leaving) return;
    setLeaving(true);
    if (withSound) playWelcome();
    onEnter(withSound);
  };

  return (
    <motion.div
      ref={first}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to Hydra"
      className="fixed inset-0 z-[80] flex flex-col items-center justify-center overflow-y-auto bg-abyss-0 px-6 py-8 text-center outline-none"
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
    >
      <div className="h-[min(44vh,380px)] w-[min(44vh,380px,90vw)] shrink-0 transition-opacity duration-500" style={{ opacity: ready ? 1 : 0 }}>
        <HydraOrb onReady={() => setReady(true)} />
      </div>
      <h1 className="mt-3 font-display text-[clamp(3.5rem,14vw,6rem)] font-bold leading-[0.95] text-ink">Hydra</h1>
      <p className="mt-3 max-w-sm text-lg leading-snug text-ink-dim">
        Three AI heads,{" "}
        {HEADS.map((h, i) => (
          <span key={h.id}>
            <span className="font-semibold" style={{ color: inkOf(h.color) }}>
              {h.name}
            </span>
            {i === 0 ? ", " : i === 1 ? " and " : ""}
          </span>
        ))}
        , and one clear answer.
      </p>
      <div className="mt-8 flex w-full max-w-xs flex-col gap-2">
        <button onClick={() => enter(true)} className="press flex min-h-12 items-center justify-center gap-2 rounded-full bg-glow px-6 text-[17px] font-semibold text-abyss-0 hover:bg-glow-soft">
          <Volume2 size={18} /> {returning ? "Continue with sound" : "Enter with sound"}
        </button>
        <button onClick={() => enter(false)} className="press min-h-12 rounded-full px-6 text-[17px] text-ink-dim hover:bg-abyss-2 hover:text-ink">
          Enter in silence
        </button>
      </div>
    </motion.div>
  );
}
