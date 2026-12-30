"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Gauge, Menu, Sparkles, Zap } from "lucide-react";
import clsx from "clsx";
import { useHydra, useActiveChat, today } from "@/lib/store";
import { HEADS, getHead } from "@/lib/models";
import { LANGUAGES, allPersonas, getPersona } from "@/lib/personas";
import { useUI } from "@/lib/ui";
import { usePersonaColor } from "@/lib/useTheme";
import { sfx } from "@/lib/sfx";
import MusicPlayer from "./MusicPlayer";

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const on = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && close();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("pointerdown", on);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", on);
      window.removeEventListener("keydown", esc);
    };
  }, [open, close]);
  return ref;
}

function Dropdown({
  label,
  trigger,
  children,
  align = "left",
  width = "sm:w-72",
}: {
  label: string;
  trigger: (open: boolean) => React.ReactNode;
  children: (close: () => void) => React.ReactNode;
  align?: "left" | "right";
  width?: string;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const ref = useOutside(open, close);
  return (
    <div ref={ref} className="sm:relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={label}>
        {trigger(open)}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            className={clsx(
              // On phones the menu spans the bar, so it can't run off the screen.
              "glass-strong absolute inset-x-3 top-full z-50 mt-2 rounded-2xl p-1.5 shadow-2xl",
              width,
              align === "right" ? "sm:left-auto sm:right-0" : "sm:left-0 sm:right-auto",
            )}
            style={{ background: "color-mix(in srgb, var(--abyss-1) 96%, transparent)" }}
          >
            {children(close)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function TopBar({ onMenu, onTokens }: { onMenu: () => void; onTokens: () => void }) {
  const settings = useHydra((s) => s.settings);
  useHydra((s) => s.settings.customPersonas); // re-render when custom personas change
  const setSettings = useHydra((s) => s.setSettings);
  const daily = useHydra((s) => s.daily);
  const chat = useActiveChat();
  const personaId = chat?.personaId ?? settings.personaId;
  const persona = getPersona(personaId);
  const personaColor = usePersonaColor(persona.color);
  const head = getHead(settings.headId);
  const t = daily[today()];
  const todayTokens = (t?.prompt ?? 0) + (t?.completion ?? 0);

  const choosePersona = (id: string) => {
    sfx("click");
    setSettings({ personaId: id });
    // An empty chat adopts the new persona; existing chats keep theirs.
    const st = useHydra.getState();
    if (chat && chat.messages.length === 0)
      useHydra.setState({ chats: st.chats.map((c) => (c.id === chat.id ? { ...c, personaId: id } : c)) });
    else if (chat) st.setActive(null);
  };

  return (
    <header className="@container relative z-30 flex items-center gap-1.5 px-2 py-3 sm:gap-2 sm:px-5">
      <button onClick={onMenu} className="tap flex items-center rounded-xl p-1.5 text-ink-dim hover:bg-white/5 lg:hidden" aria-label="Open menu">
        <Menu size={20} />
      </button>

      <div data-tour="persona">
      <Dropdown
        width="sm:w-80"
        label={`Persona: ${persona.name}`}
        trigger={(open) => (
          <span className="flex items-center gap-1.5 rounded-2xl border border-line bg-white/[0.03] py-1.5 pl-1.5 pr-2 transition hover:border-glow/30 sm:gap-2 sm:pr-3">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-xl text-base"
              style={{ background: personaColor + "22", boxShadow: `0 0 16px ${personaColor}44` }}
            >
              {persona.emoji}
            </span>
            <span className="hidden text-left sm:block">
              <span className="block max-w-[120px] truncate font-display text-[13px] font-semibold leading-tight text-ink">{persona.name}</span>
              <span className="hidden whitespace-nowrap text-[10px] leading-tight text-ink-faint @min-[800px]:block">{persona.title}</span>
            </span>
            <ChevronDown size={14} className={clsx("text-ink-faint transition", open && "rotate-180")} />
          </span>
        )}
      >
        {(close) => (
          <div>
            <div className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-faint">Choose a persona</div>
            {allPersonas().map((p) => (
              <div key={p.id} className="group flex items-center">
              <button
                onClick={() => {
                  choosePersona(p.id);
                  close();
                }}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-white/5"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl text-lg" style={{ background: p.color + "22" }}>
                  {p.emoji}
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-medium text-ink">{p.name}</span>
                  <span className="block text-xs text-ink-faint">{p.title}</span>
                </span>
                {p.id === personaId && <Check size={16} className="text-glow" />}
              </button>
              {p.custom && (
                <button
                  onClick={() => {
                    useUI.getState().openBuilder(p.id);
                    close();
                  }}
                  className="mr-1 rounded-lg px-2 py-1 text-[11px] text-ink-faint opacity-100 hover:bg-white/5 hover:text-ink sm:opacity-0 sm:group-hover:opacity-100"
                  aria-label={`Edit ${p.name}`}
                >
                  Edit
                </button>
              )}
              </div>
            ))}
            <div className="mx-2 my-1.5 h-px bg-line" />
            <button
              onClick={() => {
                useUI.getState().openBuilder(null);
                close();
              }}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-glow transition hover:bg-glow/10"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-dashed border-glow/50 text-lg">+</span>
              Create your own persona
            </button>
          </div>
        )}
      </Dropdown>
      </div>

      <div data-tour="head">
      <Dropdown
        width="sm:w-80"
        label={`AI head: ${head.name}`}
        trigger={(open) => (
          <span className="flex items-center gap-1.5 rounded-2xl border border-line bg-white/[0.03] px-2.5 py-2.5 text-[13px] transition hover:border-glow/30 sm:gap-2 sm:px-3">
            <span className="h-2 w-2 rounded-full" style={{ background: head.color, boxShadow: `0 0 8px ${head.color}` }} />
            <span className="hidden font-medium text-ink sm:inline">{settings.council === true || settings.council === "on" ? "Council" : head.name}</span>
            {settings.auto && <Sparkles size={12} className="hidden text-glow sm:block" />}
            <ChevronDown size={14} className={clsx("text-ink-faint transition", open && "rotate-180")} />
          </span>
        )}
      >
        {(close) => (
          <div>
            <div className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-faint">Choose a head</div>
            {HEADS.map((h) => (
              <button
                key={h.id}
                onClick={() => {
                  sfx("click");
                  setSettings({ headId: h.id });
                  close();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-white/5"
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: h.color, boxShadow: `0 0 10px ${h.color}` }} />
                <span className="flex-1">
                  <span className="block text-sm font-medium text-ink">{h.name}</span>
                  <span className="block text-xs text-ink-faint">{h.tagline}{h.web ? "" : " · no web search"}</span>
                </span>
                {h.id === settings.headId && <Check size={16} className="text-glow" />}
              </button>
            ))}
            <div className="mx-2 my-1.5 h-px bg-line" />
            <button
              onClick={() => setSettings({ auto: !settings.auto })}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-white/5"
            >
              <Zap size={15} className="text-glow" />
              <span className="flex-1">
                <span className="block text-sm text-ink">Auto-switch heads</span>
                <span className="block text-xs text-ink-faint">If one head is busy, another answers</span>
              </span>
              <span className={clsx("relative h-5 w-9 rounded-full transition", settings.auto ? "bg-glow" : "bg-white/10")}>
                <span
                  className={clsx("absolute top-0.5 h-4 w-4 rounded-full bg-[#fff] transition-all", settings.auto ? "left-[18px]" : "left-0.5")}
                />
              </span>
            </button>
          </div>
        )}
      </Dropdown>
      </div>

      {/* Hydra rests here while you chat, so it never covers a message. */}
      <div id="orb-slot" className="min-w-14 flex-1 self-stretch" />

      <MusicPlayer />

      <div className="hidden rounded-2xl border border-line bg-white/[0.03] p-1 sm:flex" role="radiogroup" aria-label="Reply language">
        {LANGUAGES.map((l) => (
          <button
            key={l.id}
            role="radio"
            aria-checked={settings.lang === l.id}
            onClick={() => {
              sfx("click");
              setSettings({ lang: l.id });
            }}
            className={clsx(
              "relative rounded-xl px-1.5 py-1.5 text-[11px] font-semibold transition sm:px-2.5",
              settings.lang === l.id ? "text-abyss-0" : "text-ink-dim hover:text-ink",
            )}
          >
            {settings.lang === l.id && (
              <motion.span layoutId="lang-pill" className="absolute inset-0 rounded-xl bg-glow shadow-[0_0_14px_rgb(var(--glow-rgb)/0.6)]" />
            )}
            <span className="relative">{l.short}</span>
          </button>
        ))}
      </div>

      <button
        onClick={onTokens}
        className="hidden items-center gap-1.5 rounded-2xl border border-line bg-white/[0.03] px-2.5 py-2.5 text-[12px] sm:flex text-ink-dim transition hover:border-glow/30 hover:text-ink sm:px-3 xl:hidden"
        aria-label="Open token dashboard"
        data-tour="tokens"
      >
        <Gauge size={15} className="text-glow" />
        <span className="hidden font-mono sm:inline">{todayTokens.toLocaleString()}</span>
      </button>
    </header>
  );
}
