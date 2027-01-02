"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Gauge, Menu, Plus } from "lucide-react";
import clsx from "clsx";
import { useHydra, useActiveChat } from "@/lib/store";
import { HEADS, getHead } from "@/lib/models";
import { LANGUAGES, allPersonas, getPersona } from "@/lib/personas";
import { useUI } from "@/lib/ui";
import { sfx } from "@/lib/sfx";
import MusicPlayer from "./MusicPlayer";
import { HeadDots, PersonaMark } from "./HydraMark";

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
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            className={clsx(
              // On phones the menu spans the bar, so it can't run off the screen.
              "glass-strong absolute inset-x-3 top-full z-50 mt-1.5 max-h-[70dvh] overflow-y-auto rounded-2xl p-1.5",
              width,
              align === "right" ? "origin-top-right sm:left-auto sm:right-0" : "origin-top-left sm:left-0 sm:right-auto",
            )}
          >
            {children(close)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function TopBar({ onMenu, onTokens, docked }: { onMenu: () => void; onTokens: () => void; docked: boolean }) {
  const settings = useHydra((s) => s.settings);
  useHydra((s) => s.settings.customPersonas); // re-render when custom personas change
  const setSettings = useHydra((s) => s.setSettings);
  const chat = useActiveChat();
  const personaId = chat?.personaId ?? settings.personaId;
  const persona = getPersona(personaId);
  const head = getHead(settings.headId);

  const choosePersona = (id: string) => {
    sfx("click");
    setSettings({ personaId: id });
    // An empty chat adopts the new persona; existing chats keep theirs.
    const st = useHydra.getState();
    if (chat && chat.messages.length === 0)
      useHydra.setState({ chats: st.chats.map((c) => (c.id === chat.id ? { ...c, personaId: id } : c)) });
    else if (chat) st.setActive(null);
  };

  const council = settings.council === true || settings.council === "on";

  return (
    <header className="@container relative z-20 flex h-14 shrink-0 items-center gap-0.5 border-b border-line px-2 sm:gap-1 sm:px-3">
      <button onClick={onMenu} className="tap flex items-center rounded-xl p-1.5 text-ink-dim hover:bg-abyss-3/60 lg:hidden" aria-label="Open menu">
        <Menu size={20} />
      </button>

      {/* Hydra rests here while you chat, so it never covers a message. */}
      <div id="orb-slot" className={clsx("h-10 shrink-0", docked ? "w-10" : "w-0")} />

      <div data-tour="persona">
      <Dropdown
        width="sm:w-80"
        label={`Persona: ${persona.name}`}
        trigger={(open) => (
          <span className={clsx("press flex h-10 items-center gap-2 rounded-xl px-2 hover:bg-abyss-2", open && "bg-abyss-2")}>
            {persona.id !== "hydra" && <PersonaMark persona={persona} size={22} />}
            <span className="max-w-[88px] truncate font-display text-[15px] font-semibold text-ink sm:max-w-[140px]">{persona.name}</span>
            <ChevronDown size={14} className="text-ink-faint" />
          </span>
        )}
      >
        {(close) => (
          <div>
            <div className="px-3 pb-1 pt-2 text-sm text-ink-faint">Choose a persona</div>
            {allPersonas().map((p) => (
              <div key={p.id} className="group flex items-center">
              <button
                onClick={() => {
                  choosePersona(p.id);
                  close();
                }}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-abyss-3/60"
              >
                <PersonaMark persona={p} size={24} />
                <span className="flex-1">
                  <span className="block text-[15px] font-medium text-ink">{p.name}</span>
                  <span className="block text-sm leading-snug text-ink-faint">{p.title}</span>
                </span>
                {p.id === personaId && <Check size={16} className="text-glow" />}
              </button>
              {p.custom && (
                <button
                  onClick={() => {
                    useUI.getState().openBuilder(p.id);
                    close();
                  }}
                  className="mr-1 rounded-lg px-2 py-1 text-xs text-ink-faint opacity-100 hover:bg-abyss-3/60 hover:text-ink sm:opacity-0 sm:group-hover:opacity-100"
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
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-glow transition hover:bg-abyss-3/60"
            >
              <Plus size={20} className="mx-0.5" />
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
          <span className={clsx("press flex h-10 items-center gap-2 rounded-xl px-2 text-[15px] hover:bg-abyss-2", open && "bg-abyss-2")}>
            {council ? <HeadDots /> : <span className="h-2.5 w-2.5 rounded-full" style={{ background: head.color }} />}
            <span className="text-ink-dim max-[359px]:sr-only">{council ? "All three" : head.name}</span>
            <ChevronDown size={14} className="text-ink-faint" />
          </span>
        )}
      >
        {(close) => (
          <div>
            <div className="px-3 pb-1 pt-2 text-sm text-ink-faint">Choose a head</div>
            {HEADS.map((h) => (
              <button
                key={h.id}
                onClick={() => {
                  sfx("click");
                  setSettings({ headId: h.id });
                  close();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-abyss-3/60"
              >
                <span className="h-3 w-3 rounded-full" style={{ background: h.color }} />
                <span className="flex-1">
                  <span className="block text-[15px] font-medium text-ink">{h.name}</span>
                  <span className="block text-sm leading-snug text-ink-faint">{h.tagline}{h.web ? "" : " · no web search"}</span>
                </span>
                {h.id === settings.headId && <Check size={16} className="text-glow" />}
              </button>
            ))}
            <div className="mx-2 my-1.5 h-px bg-line" />
            <button
              role="switch"
              aria-checked={settings.auto}
              onClick={() => setSettings({ auto: !settings.auto })}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-abyss-3/60"
            >
              <span className="flex-1">
                <span className="block text-[15px] font-medium text-ink">Auto-switch heads</span>
                <span className="block text-sm leading-snug text-ink-faint">If one head is busy, another answers</span>
              </span>
              <span className={clsx("relative h-5 w-9 rounded-full transition", settings.auto ? "bg-glow" : "bg-ink-faint/50")}>
                <span
                  className={clsx("absolute top-0.5 h-4 w-4 rounded-full bg-[#fff] transition-all", settings.auto ? "left-[18px]" : "left-0.5")}
                />
              </span>
            </button>
          </div>
        )}
      </Dropdown>
      </div>

      <div className="flex-1" />

      <MusicPlayer />

      <div className="hidden items-center rounded-xl bg-abyss-2 p-0.5 sm:flex" role="radiogroup" aria-label="Reply language">
        {LANGUAGES.map((l) => (
          <button
            key={l.id}
            role="radio"
            aria-checked={settings.lang === l.id}
            aria-label={l.label}
            title={`Answer in ${l.label}`}
            onClick={() => {
              sfx("click");
              setSettings({ lang: l.id });
            }}
            className={clsx("press h-8 rounded-lg px-2.5 text-sm", settings.lang === l.id ? "bg-abyss-0 font-semibold text-ink ring-1 ring-line" : "text-ink-dim hover:text-ink")}
          >
            {l.short}
          </button>
        ))}
      </div>

      <button onClick={onTokens} className="press hidden h-10 items-center gap-2 rounded-xl px-2.5 text-[15px] text-ink-dim hover:bg-abyss-2 hover:text-ink sm:flex" aria-label="Usage: speed, tokens and free limit" title="Speed, tokens and free limit" data-tour="tokens">
        <Gauge size={18} />
        <span className="hidden @min-[760px]:inline">Usage</span>
      </button>
    </header>
  );
}
