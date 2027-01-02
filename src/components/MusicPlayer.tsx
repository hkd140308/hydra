"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Music2, Pause, Play, SkipBack, SkipForward, Volume1, Volume2, VolumeX } from "lucide-react";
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
        <span key={i} className="h-full w-[3px] origin-bottom rounded-full bg-current transition-transform duration-75" />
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
      <div className="flex items-center gap-1 rounded-xl p-0.5">
        <button
          onClick={() => setOpen((v) => !v)}
          className="press hit flex h-9 items-center gap-1 rounded-lg px-1 text-left text-ink-dim hover:bg-abyss-2 hover:text-ink"
          aria-label="Soundtrack: choose a track"
          aria-expanded={open}
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full">
            {playing ? <Eq playing /> : <Music2 size={18} />}
          </span>
          <span className="hidden max-w-[110px] truncate text-sm @min-[900px]:block">{t.name}</span>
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
            className="glass-strong absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-24px)] rounded-2xl p-2 shadow-pop"
          >
            <div className="flex items-center justify-between px-2 pb-2 pt-1">
              <div>
                <div className="text-xs font-semibold text-ink-faint">Hydra soundtrack</div>
                <div className="text-xs text-ink-faint">Original music, generated live</div>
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
                    "flex h-7 w-7 items-center justify-center rounded-lg text-xs",
                    i === track ? "bg-glow text-abyss-0" : "text-ink-faint",
                  )}
                >
                  {i === track && playing ? <Eq playing bars={3} className="h-3 " /> : i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-ink">{tr.name}</span>
                  <span className="block truncate text-xs text-ink-faint">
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
                className="flex h-9 w-9 items-center justify-center rounded-full bg-glow text-abyss-0"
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
