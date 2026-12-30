"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Pause, Play, SkipBack, SkipForward, Volume1, Volume2, VolumeX } from "lucide-react";
import clsx from "clsx";
import { musicLevels, TRACKS, useMusic } from "@/lib/music";

/** Live equalizer bars driven by the music. */
function Eq({ playing, bars = 4, className }: { playing: boolean; bars?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const tick = () => {
      const lv = playing ? musicLevels(bars) : [];
      Array.from(el.children).forEach((c, i) => {
        const v = playing ? Math.max(0.18, lv[i] ?? 0) : 0.18;
        (c as HTMLElement).style.transform = `scaleY(${v})`;
      });
      if (playing) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [playing, bars]);
  return (
    <span ref={ref} className={clsx("flex h-4 items-end gap-[2px]", className)} aria-hidden>
      {Array.from({ length: bars }).map((_, i) => (
        <span key={i} className="h-full w-[3px] origin-bottom rounded-full bg-glow transition-transform duration-75" style={{ boxShadow: "0 0 6px var(--glow)" }} />
      ))}
    </span>
  );
}

/** "Now playing" pill + track list, like a mini music app. */
export default function MusicPlayer() {
  const { playing, track, volume, toggle, next, prev, select, setVolume } = useMusic();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const t = TRACKS[track];

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  const VolIcon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div ref={ref} className="relative" data-tour="music">
      <div className="flex items-center gap-1 rounded-2xl border border-line bg-white/[0.03] p-1 transition hover:border-glow/30 sm:pl-1.5">
        <button
          onClick={() => setOpen((v) => !v)}
          className="hit flex items-center gap-2 rounded-xl px-0.5 py-0.5 text-left sm:px-1.5 sm:py-1"
          aria-label="Soundtrack: choose a track"
          aria-expanded={open}
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full border border-glow/30 bg-glow/10">
            <Eq playing={playing} />
          </span>
          <span className="hidden min-w-0 whitespace-nowrap @min-[800px]:block">
            <span className="block font-mono text-[9px] uppercase leading-tight tracking-[0.18em] text-ink-faint">
              {playing ? "Now playing" : "Paused"} · {track + 1}/{TRACKS.length}
            </span>
            <span className="block max-w-[110px] truncate text-[12px] font-medium leading-tight text-ink">{t.name}</span>
          </span>
        </button>
        <button
          onClick={toggle}
          className="hidden h-7 w-7 items-center justify-center rounded-full text-ink-dim transition hover:bg-white/5 hover:text-glow sm:flex"
          aria-label={playing ? "Pause music" : "Play music"}
        >
          {playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
        </button>
        <button
          onClick={next}
          className="hidden h-7 w-7 items-center justify-center rounded-full text-ink-dim transition hover:bg-white/5 hover:text-glow sm:flex"
          aria-label="Next track"
        >
          <SkipForward size={14} fill="currentColor" />
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            className="glass-strong absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-24px)] rounded-2xl p-2 shadow-2xl"
          >
            <div className="flex items-center justify-between px-2 pb-2 pt-1">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-faint">Hydra soundtrack</div>
                <div className="text-[11px] text-ink-faint">Original music, generated live</div>
              </div>
              <Eq playing={playing} bars={6} className="h-5" />
            </div>
            {TRACKS.map((tr, i) => (
              <button
                key={tr.id}
                onClick={() => {
                  select(i);
                  if (!playing) toggle();
                }}
                className={clsx(
                  "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition",
                  i === track ? "bg-glow/10" : "hover:bg-white/5",
                )}
              >
                <span
                  className={clsx(
                    "flex h-7 w-7 items-center justify-center rounded-lg font-mono text-[11px]",
                    i === track ? "bg-glow text-abyss-0" : "bg-white/5 text-ink-faint",
                  )}
                >
                  {i === track && playing ? <Eq playing bars={3} className="h-3 [&>span]:bg-abyss-0 [&>span]:shadow-none" /> : i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-ink">{tr.name}</span>
                  <span className="block truncate text-[11px] text-ink-faint">
                    {tr.mood} · {tr.bpm} bpm
                  </span>
                </span>
                {i === track && <Check size={14} className="text-glow" />}
              </button>
            ))}
            <div className="mt-1 flex items-center gap-2 border-t border-line px-2 pt-2.5">
              <button onClick={prev} className="rounded-full p-1.5 text-ink-dim hover:text-glow" aria-label="Previous track">
                <SkipBack size={15} fill="currentColor" />
              </button>
              <button
                onClick={toggle}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-glow text-abyss-0 shadow-[0_0_18px_rgb(var(--glow-rgb)/0.6)]"
                aria-label={playing ? "Pause music" : "Play music"}
              >
                {playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
              </button>
              <button onClick={next} className="rounded-full p-1.5 text-ink-dim hover:text-glow" aria-label="Next track">
                <SkipForward size={15} fill="currentColor" />
              </button>
              <button onClick={() => setVolume(volume === 0 ? 0.55 : 0)} className="ml-auto text-ink-dim hover:text-ink" aria-label="Mute music">
                <VolIcon size={15} />
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="w-24 accent-[var(--glow)]"
                aria-label="Music volume"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
