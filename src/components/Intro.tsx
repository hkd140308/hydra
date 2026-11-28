"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import { ChevronRight } from "lucide-react";
import { sfx } from "@/lib/sfx";
import { HEADS } from "@/lib/models";

const HydraOrb = dynamic(() => import("./HydraOrb"), { ssr: false });

const LETTERS = "HYDRA".split("");

export default function Intro({ onEnter }: { onEnter: () => void }) {
  const [leaving, setLeaving] = useState(false);

  const enter = () => {
    if (leaving) return;
    sfx("enter");
    setLeaving(true);
    setTimeout(onEnter, 1100);
  };

  return (
    <motion.div
      className="fixed inset-0 z-[80] flex flex-col items-center justify-center overflow-hidden bg-abyss-0"
      initial={{ opacity: 1 }}
      animate={leaving ? { opacity: 0 } : { opacity: 1 }}
      transition={{ duration: 1.1, ease: [0.7, 0, 0.3, 1] }}
    >
      <div
        className="absolute inset-0"
        style={{ background: "radial-gradient(70% 55% at 50% 42%, #0b3352 0%, #041226 45%, #01040b 100%)" }}
      />

      <motion.div
        className="relative h-[46vmin] w-[46vmin] min-h-[240px] min-w-[240px]"
        style={{ mixBlendMode: "screen", maskImage: "radial-gradient(circle closest-side at 50% 50%, #000 66%, transparent 100%)", WebkitMaskImage: "radial-gradient(circle closest-side at 50% 50%, #000 66%, transparent 100%)" }}
        initial={{ opacity: 0, y: 120, scale: 0.6 }}
        animate={leaving ? { scale: 6, opacity: 0 } : { opacity: 1, y: 0, scale: 1 }}
        transition={leaving ? { duration: 1.1, ease: [0.7, 0, 0.3, 1] } : { duration: 2.2, ease: [0.16, 1, 0.3, 1] }}
      >
        <HydraOrb />
      </motion.div>

      <div className="relative -mt-4 flex select-none" aria-label="Hydra">
        {LETTERS.map((l, i) => (
          <motion.span
            key={i}
            className="hydra-title text-[16vw] font-black leading-none tracking-[0.12em] sm:text-[7.5rem]"
            initial={{ opacity: 0, y: 40, filter: "blur(18px)" }}
            animate={leaving ? { opacity: 0, y: -30, filter: "blur(12px)" } : { opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ delay: leaving ? i * 0.04 : 1 + i * 0.12, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          >
            {l}
          </motion.span>
        ))}
      </div>

      <motion.p
        className="relative mt-3 text-center text-sm uppercase tracking-[0.5em] text-ink-dim sm:text-base"
        initial={{ opacity: 0 }}
        animate={{ opacity: leaving ? 0 : 1 }}
        transition={{ delay: leaving ? 0 : 1.9, duration: 1 }}
      >
        Many heads. One mind.
      </motion.p>

      <motion.div
        className="relative mt-6 flex flex-wrap justify-center gap-2 px-6"
        initial={{ opacity: 0 }}
        animate={{ opacity: leaving ? 0 : 1 }}
        transition={{ delay: leaving ? 0 : 2.3, duration: 1 }}
      >
        {HEADS.map((h) => (
          <span
            key={h.id}
            className="rounded-full border px-3 py-1 text-[10px] uppercase tracking-[0.2em]"
            style={{ borderColor: h.color + "44", color: h.color }}
          >
            {h.name}
          </span>
        ))}
      </motion.div>

      <motion.button
        onClick={enter}
        className="group relative mt-10 flex items-center gap-3 overflow-hidden rounded-full border border-glow/50 bg-glow/10 px-8 py-4 font-display text-sm font-semibold uppercase tracking-[0.3em] text-ink shadow-[0_0_50px_-10px_rgba(62,242,224,0.8)] backdrop-blur"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: leaving ? 0 : 1, y: 0 }}
        transition={{ delay: leaving ? 0 : 2.6, duration: 0.8 }}
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.97 }}
      >
        <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition duration-700 group-hover:translate-x-full" />
        Dive in
        <ChevronRight size={18} className="transition group-hover:translate-x-1" />
      </motion.button>

      <motion.div
        className="relative mt-4 text-[11px] tracking-[0.2em] text-ink-faint"
        initial={{ opacity: 0 }}
        animate={{ opacity: leaving ? 0 : 0.8 }}
        transition={{ delay: leaving ? 0 : 3.2 }}
      >
        🔊 Sound on for the full experience
      </motion.div>

      <button
        onClick={() => {
          setLeaving(true);
          setTimeout(onEnter, 400);
        }}
        className="absolute bottom-6 right-6 rounded-full border border-line px-4 py-2 text-[11px] uppercase tracking-[0.25em] text-ink-faint transition hover:text-ink"
      >
        Skip
      </button>
    </motion.div>
  );
}
