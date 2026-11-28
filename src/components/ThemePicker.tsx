"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import clsx from "clsx";
import { useHydra } from "@/lib/store";
import { THEMES, getTheme, type ThemeId } from "@/lib/theme";
import { useMusic } from "@/lib/music";
import { audioContext } from "@/lib/sfx";

/** Keeps <html data-theme> in sync with the saved skin. */
export function ThemeApplier() {
  const theme = useHydra((s) => s.settings.theme ?? "abyss");
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", getTheme(theme).bg[3]);
  }, [theme]);
  return null;
}

function whoosh() {
  if (!useHydra.getState().settings.sound) return;
  const ctx = audioContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = 1.4;
  f.frequency.setValueAtTime(300, t);
  f.frequency.exponentialRampToValueAtTime(4000, t + 0.55);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.25, t + 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.8);
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(520, t + 0.3);
  o.frequency.exponentialRampToValueAtTime(1040, t + 0.6);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.0001, t + 0.3);
  og.gain.exponentialRampToValueAtTime(0.05, t + 0.35);
  og.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
  o.connect(og).connect(ctx.destination);
  o.start(t + 0.3);
  o.stop(t + 1);
}

/** A ring of colour that sweeps the screen from where you tapped. */
function Wave({ x, y, color, onDone }: { x: number; y: number; color: string; onDone: () => void }) {
  return createPortal(
    <motion.div
      className="pointer-events-none fixed z-[95] rounded-full"
      style={{ left: x, top: y, translateX: "-50%", translateY: "-50%", background: `radial-gradient(circle, ${color}cc, ${color}33 45%, transparent 70%)` }}
      initial={{ width: 0, height: 0, opacity: 1 }}
      animate={{ width: "300vmax", height: "300vmax", opacity: 0 }}
      transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
      onAnimationComplete={onDone}
    />,
    document.body,
  );
}

export function useSetTheme() {
  const setSettings = useHydra((s) => s.setSettings);
  const [wave, setWave] = useState<{ x: number; y: number; color: string; key: number } | null>(null);
  const set = (id: ThemeId, e?: { clientX: number; clientY: number }) => {
    if ((useHydra.getState().settings.theme ?? "abyss") === id) return;
    const t = getTheme(id);
    whoosh();
    setWave({ x: e?.clientX ?? window.innerWidth / 2, y: e?.clientY ?? window.innerHeight / 2, color: t.glow, key: Date.now() });
    setTimeout(() => setSettings({ theme: id }), 120);
    // switch to the skin's signature soundtrack if music is playing
    const m = useMusic.getState();
    if (m.playing && m.track !== t.track) m.select(t.track);
  };
  const node = (
    <AnimatePresence>{wave && <Wave key={wave.key} x={wave.x} y={wave.y} color={wave.color} onDone={() => setWave(null)} />}</AnimatePresence>
  );
  return { set, node };
}

/** Row of four glowing swatches (sidebar). */
export function ThemeSwatches() {
  const current = useHydra((s) => s.settings.theme ?? "abyss");
  const { set, node } = useSetTheme();
  return (
    <div className="flex items-center gap-2 px-1" role="radiogroup" aria-label="Theme">
      {THEMES.map((t) => (
        <button
          key={t.id}
          role="radio"
          aria-checked={current === t.id}
          aria-label={`${t.name} theme`}
          title={`${t.name}: ${t.tagline}`}
          onClick={(e) => set(t.id, e)}
          className={clsx(
            "relative h-7 flex-1 overflow-hidden rounded-lg border transition",
            current === t.id ? "scale-105 border-white/70" : "border-white/10 hover:border-white/40",
          )}
          style={{
            background: `linear-gradient(135deg, ${t.heads[0]}, ${t.glow} 55%, ${t.bg[0]})`,
            boxShadow: current === t.id ? `0 0 16px ${t.glow}aa` : undefined,
          }}
        >
          <span className="absolute inset-0 flex items-center justify-center text-[12px]">{t.emoji}</span>
        </button>
      ))}
      {node}
    </div>
  );
}

/** Big theme cards (settings). */
export function ThemeCards() {
  const current = useHydra((s) => s.settings.theme ?? "abyss");
  const { set, node } = useSetTheme();
  return (
    <div className="grid grid-cols-2 gap-2">
      {THEMES.map((t) => (
        <motion.button
          key={t.id}
          whileTap={{ scale: 0.97 }}
          onClick={(e) => set(t.id, e)}
          role="radio"
          aria-checked={current === t.id}
          className={clsx("relative overflow-hidden rounded-2xl border p-3 text-left transition", current === t.id ? "border-white/60" : "border-line hover:border-white/30")}
          style={{
            background: `radial-gradient(120% 90% at 0% 0%, ${t.bg[0]}, ${t.bg[3]})`,
            boxShadow: current === t.id ? `0 0 30px -8px ${t.glow}` : undefined,
          }}
        >
          <div className="flex gap-1">
            {[t.glow, t.glow2, t.glow3].map((c) => (
              <span key={c} className="h-3 w-3 rounded-full" style={{ background: c, boxShadow: `0 0 8px ${c}` }} />
            ))}
          </div>
          <div className="mt-2 text-sm font-semibold" style={{ color: t.glow }}>
            {t.emoji} {t.name}
          </div>
          <div className="text-[11px] text-white/60">{t.tagline}</div>
        </motion.button>
      ))}
      {node}
    </div>
  );
}
