"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import { Music2, VolumeX } from "lucide-react";
import { HEADS } from "@/lib/models";
import { playWelcome, TRACKS } from "@/lib/music";
import HudCorners from "./fx/HudCorners";

const HydraOrb = dynamic(() => import("./HydraOrb"), { ssr: false });

const LETTERS = "HYDRA".split("");
const BOOT_LINES = [
  "initializing abyssal core",
  "waking LEVIATHAN · deep reasoning",
  "waking VIPER · vision + speed",
  "waking SPRITE · quick wit",
  "linking voice, web & council",
  "neural link established",
];

type Phase = "boot" | "gate" | "launch";

/**
 * The welcome sequence: a boot screen (counter + log), the gate where the 3D Hydra rises
 * and you choose sound, then a launch burst that dives into the app.
 */
export default function Intro({ returning, onEnter }: { returning: boolean; onEnter: (withSound: boolean) => void }) {
  const [phase, setPhase] = useState<Phase>("boot");
  const [count, setCount] = useState(0);
  const [lines, setLines] = useState(0);
  const gateRef = useRef<HTMLDivElement>(null);
  const [orbTop, setOrbTop] = useState(0);
  // place the creature over the space the gate layout reserves for it
  useEffect(() => {
    const place = () => {
      const slot = document.getElementById("intro-orb-slot");
      if (slot) setOrbTop(slot.getBoundingClientRect().top);
    };
    place();
    const id = setInterval(place, 200);
    window.addEventListener("resize", place);
    return () => {
      clearInterval(id);
      window.removeEventListener("resize", place);
    };
  }, [phase]);
  const bootMs = returning ? 1300 : 2600;

  // boot: counter 0→100 and the log typing in
  useEffect(() => {
    if (phase !== "boot") return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / bootMs);
      const eased = 1 - Math.pow(1 - p, 2.2);
      setCount(Math.round(eased * 100));
      setLines(Math.min(BOOT_LINES.length, Math.floor(p * (BOOT_LINES.length + 0.6))));
      if (p < 1) raf = requestAnimationFrame(tick);
      else setTimeout(() => setPhase("gate"), 250);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, bootMs]);

  const enter = (withSound: boolean) => {
    if (phase === "launch") return;
    if (withSound) playWelcome();
    setPhase("launch");
    setTimeout(() => onEnter(withSound), withSound ? 2100 : 1300);
  };

  const launch = phase === "launch";

  return (
    <motion.div
      className="night-scope fixed inset-0 z-[80] flex flex-col items-center justify-center overflow-hidden bg-abyss-0"
      exit={{ opacity: 0 }}
      transition={{ duration: 0.6 }}
    >
      <div className="absolute inset-0" style={{ background: "radial-gradient(70% 55% at 50% 42%, var(--bg-1) 0%, var(--bg-2) 45%, var(--bg-4) 100%)" }} />
      <div className="scanlines pointer-events-none absolute inset-0" />
      {/* perspective grid floor */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[42vh] overflow-hidden opacity-70"
        style={{ perspective: "520px", maskImage: "linear-gradient(to top, #000, transparent)", WebkitMaskImage: "linear-gradient(to top, #000, transparent)" }}
      >
        <div className="holo-grid absolute -left-1/2 -right-1/2 bottom-0 h-[260%]" style={{ transform: "rotateX(62deg)", transformOrigin: "50% 100%" }} />
      </div>

      <AnimatePresence mode="wait">
        {phase === "boot" ? (
          <motion.div
            key="boot"
            className="relative flex w-full max-w-md flex-col items-start px-6"
            exit={{ opacity: 0, scale: 0.96, filter: "blur(8px)" }}
            transition={{ duration: 0.35 }}
          >
            <motion.img
              src="/hydra.svg"
              alt=""
              className="mb-6 h-14 w-14 rounded-2xl"
              animate={{ boxShadow: ["0 0 20px rgb(var(--glow-rgb)/0.3)", "0 0 50px rgb(var(--glow-rgb)/0.8)", "0 0 20px rgb(var(--glow-rgb)/0.3)"] }}
              transition={{ duration: 1.4, repeat: Infinity }}
            />
            <div className="font-mono text-[12.5px] leading-7 text-ink-dim">
              {BOOT_LINES.slice(0, lines).map((l, i) => (
                <motion.div key={l} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className="flex gap-2">
                  <span className="text-glow">›</span>
                  <span className={i === BOOT_LINES.length - 1 ? "text-glow" : ""}>{l}</span>
                  <span className="text-ink-faint">{i < BOOT_LINES.length - 1 ? "…" : ""}</span>
                  {i < lines - 1 && i < BOOT_LINES.length - 1 && <span className="ml-auto text-[11px] text-[#86efac]">ONLINE</span>}
                </motion.div>
              ))}
              {lines < BOOT_LINES.length && <span className="caret" />}
            </div>
            <div className="mt-6 h-[3px] w-full overflow-hidden rounded-full bg-white/5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-glow via-[var(--sky)] to-glow-2"
                style={{ width: `${count}%`, boxShadow: "0 0 12px var(--glow)" }}
              />
            </div>
          </motion.div>
        ) : (
          <motion.div key="gate" className="relative flex flex-col items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            {/* space reserved for the creature, which is mounted from the start (see below) */}
            <div id="intro-orb-slot" className="h-[46vmin] w-[46vmin] min-h-[250px] min-w-[250px]" />
            <div className="relative -mt-4 flex select-none" aria-label="Hydra">
              {LETTERS.map((l, i) => (
                <motion.span
                  key={i}
                  className="hydra-title text-[16vw] font-black leading-none tracking-[0.12em] sm:text-[7.5rem]"
                  initial={{ opacity: 0, y: 40, filter: "blur(18px)" }}
                  animate={
                    launch
                      ? { opacity: 0, x: (i - 2) * 160, y: -20 + Math.abs(i - 2) * 30, rotate: (i - 2) * 14, filter: "blur(10px)" }
                      : { opacity: 1, y: 0, filter: "blur(0px)" }
                  }
                  transition={{ delay: launch ? 0.25 : 0.5 + i * 0.1, duration: launch ? 0.9 : 0.8, ease: [0.16, 1, 0.3, 1] }}
                >
                  {l}
                </motion.span>
              ))}
            </div>

            <motion.p
              className="relative mt-3 text-center text-sm uppercase tracking-[0.5em] text-ink-dim sm:text-base"
              initial={{ opacity: 0 }}
              animate={{ opacity: launch ? 0 : 1 }}
              transition={{ delay: launch ? 0 : 1.1, duration: 0.8 }}
            >
              Many heads. One mind.
            </motion.p>

            <motion.div
              className="relative mt-5 flex flex-wrap justify-center gap-2 px-6"
              initial={{ opacity: 0 }}
              animate={{ opacity: launch ? 0 : 1 }}
              transition={{ delay: launch ? 0 : 1.3, duration: 0.8 }}
            >
              {HEADS.map((h) => (
                <span key={h.id} className="rounded-full border px-3 py-1 text-[10px] uppercase tracking-[0.2em]" style={{ borderColor: h.color + "44", color: h.color }}>
                  {h.name}
                </span>
              ))}
            </motion.div>

            <motion.div
              className="relative mt-8 flex flex-col items-center gap-3"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: launch ? 0 : 1, y: 0 }}
              transition={{ delay: launch ? 0 : 1.5, duration: 0.7 }}
            >
              <motion.button
                onClick={() => enter(true)}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.97 }}
                className="group relative flex items-center gap-3 overflow-hidden rounded-full border border-glow/60 bg-glow/10 px-8 py-4 font-display text-sm font-semibold uppercase tracking-[0.3em] text-ink shadow-[0_0_50px_-8px_rgb(var(--glow-rgb)/0.9)] backdrop-blur"
              >
                <HudCorners size={10} inset={-5} pulse />
                <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition duration-700 group-hover:translate-x-full" />
                <motion.span animate={{ scale: [1, 1.25, 1] }} transition={{ duration: 1.2, repeat: Infinity }}>
                  <Music2 size={16} />
                </motion.span>
                Enter with sound
              </motion.button>
              <button
                onClick={() => enter(false)}
                className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.3em] text-ink-faint transition hover:text-ink"
              >
                <VolumeX size={13} /> Enter in silence
              </button>
              <div className="mt-1 px-6 text-center text-[10.5px] tracking-[0.2em] text-ink-faint/80">♪ {TRACKS.length} original soundtracks inside · headphones recommended</div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* The 3D Hydra starts loading during the boot countdown, so it's ready at the gate. */}
      <div ref={gateRef} className="pointer-events-none absolute inset-0 flex justify-center" style={{ top: orbTop }}>
        {/* the creature */}
        <motion.div
          className="pointer-events-none absolute h-[46vmin] w-[46vmin] min-h-[250px] min-w-[250px]"
          style={{
            mixBlendMode: "screen",
            maskImage: "radial-gradient(circle closest-side at 50% 50%, #000 66%, transparent 100%)",
            WebkitMaskImage: "radial-gradient(circle closest-side at 50% 50%, #000 66%, transparent 100%)",
          }}
          initial={{ opacity: 0, y: 100, scale: 0.6 }}
          animate={launch ? { scale: 5, opacity: 0, y: -40 } : phase === "gate" ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 100, scale: 0.6 }}
          transition={launch ? { duration: 1.5, delay: 0.35, ease: [0.7, 0, 0.3, 1] } : { duration: 1.6, ease: [0.16, 1, 0.3, 1] }}
        >
          <HydraOrb />
        </motion.div>

      </div>

      {/* boot counter, bottom-right */}
      <AnimatePresence>
        {phase === "boot" && (
          <motion.div
            exit={{ opacity: 0, y: 20 }}
            className="pointer-events-none absolute bottom-4 right-6 font-display text-[22vw] font-black leading-none sm:text-[9rem]"
            style={{ background: "linear-gradient(180deg, rgba(230,246,255,0.9), rgb(var(--glow-rgb)/0.08))", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}
          >
            {count}
          </motion.div>
        )}
      </AnimatePresence>

      {/* launch: shockwaves, beams and a flash */}
      {launch && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          {[0, 0.18, 0.36].map((d, i) => (
            <motion.span
              key={i}
              className="absolute rounded-full border-2"
              style={{ borderColor: HEADS[i]?.color ?? "var(--glow)", boxShadow: `0 0 40px ${HEADS[i]?.color ?? "var(--glow)"}` }}
              initial={{ width: 40, height: 40, opacity: 1 }}
              animate={{ width: "220vmax", height: "220vmax", opacity: 0 }}
              transition={{ duration: 1.5, delay: 0.3 + d, ease: [0.16, 1, 0.3, 1] }}
            />
          ))}
          {[-35, 0, 35].map((deg, i) => (
            <motion.span
              key={deg}
              className="absolute bottom-1/2 left-1/2 w-[3px] origin-bottom rounded-full"
              style={{ background: `linear-gradient(to top, transparent, ${HEADS[i]?.color})`, rotate: deg, boxShadow: `0 0 20px ${HEADS[i]?.color}` }}
              initial={{ height: 0, opacity: 1 }}
              animate={{ height: "90vh", opacity: 0 }}
              transition={{ duration: 0.9, delay: 0.5 + i * 0.15, ease: "easeOut" }}
            />
          ))}
          <motion.div
            className="absolute inset-0"
            style={{ background: "radial-gradient(circle, rgba(220,255,250,0.95), rgb(var(--glow-rgb)/0.5) 40%, transparent 75%)" }}
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0, 1, 0] }}
            transition={{ duration: 1.9, times: [0, 0.62, 0.78, 1] }}
          />
        </div>
      )}

      {phase !== "launch" && (
        <button
          onClick={() => enter(false)}
          className="absolute right-6 top-6 rounded-full border border-line px-4 py-2 text-[11px] uppercase tracking-[0.25em] text-ink-faint transition hover:text-ink"
        >
          Skip
        </button>
      )}
    </motion.div>
  );
}
