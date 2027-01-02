"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { MonitorSmartphone, Moon, Sun } from "lucide-react";
import clsx from "clsx";
import { useHydra, type Settings } from "@/lib/store";
import { THEMES, getTheme, type ThemeId } from "@/lib/theme";
import { useMusic } from "@/lib/music";
import { audioContext } from "@/lib/sfx";

const wantsDay = (mode: Settings["mode"]) => mode === "day" || (mode === "auto" && window.matchMedia("(prefers-color-scheme: light)").matches);

/** Is it day right now? Follows the device when set to Auto. */
export function useIsDay() {
  const mode = useHydra((s) => s.settings.mode);
  const [, bump] = useState(0);
  useEffect(() => {
    const m = window.matchMedia("(prefers-color-scheme: light)");
    const on = () => bump((n) => n + 1);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wantsDay(mode);
}

/** Change every colour in the same instant: without this, buttons fade a moment after the page around them. */
function atOnce(change: () => void) {
  const root = document.documentElement;
  root.dataset.switching = "";
  change();
  void root.offsetHeight; // settle the new colours before transitions come back
  delete root.dataset.switching;
}

/** Day and night: light sinks through the page, or the dark rises. Instant with reduced motion. */
export function setMode(mode: NonNullable<Settings["mode"]>) {
  const root = document.documentElement;
  const apply = () =>
    atOnce(() => {
      flushSync(() => useHydra.getState().setSettings({ mode }));
      root.dataset.mode = wantsDay(mode) ? "day" : "night";
    });
  const doc = document as Document & { startViewTransition?: (f: () => void) => { ready: Promise<void>; finished: Promise<void> } };
  const same = (root.dataset.mode === "day") === wantsDay(mode);
  if (same || !doc.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return apply();
  root.dataset.depth = wantsDay(mode) ? "up" : "down";
  const v = doc.startViewTransition(apply);
  v.ready.catch(() => {}); // skipped when the page is in the background; the colours still change
  void v.finished.catch(() => {}).finally(() => delete root.dataset.depth);
}

const MODES = [
  { id: "day", label: "Day", icon: Sun },
  { id: "night", label: "Night", icon: Moon },
  { id: "auto", label: "Auto", icon: MonitorSmartphone },
] as const;

export function DepthSwitch({ compact }: { compact?: boolean }) {
  const mode = useHydra((s) => s.settings.mode ?? "night");
  return (
    <div className="flex rounded-xl border border-line p-0.5" role="radiogroup" aria-label="Day or night">
      {MODES.map((m) => (
        <button
          key={m.id}
          role="radio"
          aria-checked={mode === m.id}
          onClick={() => setMode(m.id)}
          aria-label={m.label}
          title={m.id === "auto" ? "Follow this device" : m.label}
          className={clsx("tap press flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg text-sm", compact ? "px-2.5" : "px-3", mode === m.id ? "bg-abyss-3 font-semibold text-ink" : "text-ink-dim hover:text-ink")}
        >
          <m.icon size={compact ? 16 : 15} /> {!compact && m.label}
        </button>
      ))}
    </div>
  );
}

/** Keeps <html data-theme> in sync with the saved skin. */
export function ThemeApplier() {
  const theme = useHydra((s) => s.settings.theme ?? "abyss");
  const mode = useHydra((s) => s.settings.mode ?? "night");
  const day = useIsDay();
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.mode = day ? "day" : "night";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", day ? "#ffffff" : getTheme(theme).page);
    // read by the small script in layout.tsx, so the next visit opens in the right colours
    try {
      localStorage.setItem("hydra-look", `${mode} ${theme}`);
    } catch {}
  }, [theme, mode, day]);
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

export function useSetTheme() {
  const setSettings = useHydra((s) => s.setSettings);
  return (id: ThemeId) => {
    if ((useHydra.getState().settings.theme ?? "abyss") === id) return;
    const t = getTheme(id);
    whoosh();
    atOnce(() => {
      flushSync(() => setSettings({ theme: id }));
      document.documentElement.dataset.theme = id;
    });
    // switch to the skin's signature soundtrack if music is playing
    const m = useMusic.getState();
    if (m.playing && m.track !== t.track) m.select(t.track);
  };
}

/** The four skins as colour dots (sidebar). */
export function ThemeSwatches() {
  const current = useHydra((s) => s.settings.theme ?? "abyss");
  const set = useSetTheme();
  return (
    <div className="flex flex-1 items-center justify-around" role="radiogroup" aria-label="Theme">
      {THEMES.map((t) => (
        <button
          key={t.id}
          role="radio"
          aria-checked={current === t.id}
          aria-label={`${t.name} theme`}
          title={`${t.name}: ${t.tagline}`}
          onClick={() => set(t.id)}
          className="press hit flex h-8 w-7 items-center justify-center"
        >
          <span className={clsx("h-[18px] w-[18px] rounded-full ring-offset-2 ring-offset-abyss-1", current === t.id && "ring-2 ring-ink")} style={{ background: t.body }} />
        </button>
      ))}
    </div>
  );
}

/** The same skins with names and a small preview (settings). */
export function ThemeCards() {
  const current = useHydra((s) => s.settings.theme ?? "abyss");
  const set = useSetTheme();
  const day = useIsDay();
  return (
    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Theme">
      {THEMES.map((t) => (
        <button
          key={t.id}
          onClick={() => set(t.id)}
          role="radio"
          aria-checked={current === t.id}
          className={clsx("press flex items-center gap-3 rounded-xl border p-3 text-left", current === t.id ? "border-ink" : "border-line hover:border-ink-faint")}
        >
          <span className="h-9 w-9 shrink-0 rounded-full" style={{ background: day ? t.accentDay : t.glow }} />
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-medium text-ink">{t.name}</span>
            <span className="block truncate text-sm text-ink-faint">{t.tagline}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
