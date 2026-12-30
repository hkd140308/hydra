"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AudioLines,
  BookOpenText,
  Brain,
  Command,
  CornerDownLeft,
  Download,
  EyeOff,
  FileText,
  Globe,
  Languages,
  MessageSquare,
  Moon,
  Music2,
  Palette,
  PanelRight,
  Pause,
  Play,
  Plus,
  Search,
  Settings,
  SkipForward,
  Sparkles,
  Sun,
  Swords,
  UserRound,
  Wand2,
} from "lucide-react";
import clsx from "clsx";
import { councilSetting, useHydra } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { useStudy, useView } from "@/lib/study";
import { useCanvas, useLab } from "@/lib/lab";
import { PILLARS } from "./PhoneNav";
import { setMode } from "./ThemePicker";
import { allPersonas, LANGUAGES } from "@/lib/personas";
import { THEMES } from "@/lib/theme";
import { TRACKS, useMusic } from "@/lib/music";
import { usePwa } from "@/lib/pwa";
import { stopSpeaking } from "@/lib/voice";
import { useSetTheme } from "./ThemePicker";

interface Item {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  keywords?: string;
  run: () => void;
}

const score = (q: string, it: Item) => {
  if (!q) return 1;
  const hay = `${it.label} ${it.hint ?? ""} ${it.group} ${it.keywords ?? ""}`.toLowerCase();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.every((w) => hay.includes(w))) return 0;
  return (it.label.toLowerCase().startsWith(words[0]) ? 3 : 1) + (it.label.toLowerCase().includes(q.toLowerCase()) ? 2 : 0);
};

/** Ctrl/⌘ + K: jump to anything. */
export default function CommandPalette() {
  const open = useUI((s) => s.palette);
  const close = () => useUI.getState().set({ palette: false });
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const chats = useHydra((s) => s.chats);
  const settings = useHydra((s) => s.settings);
  const decks = useStudy((s) => s.decks);
  const lab = useLab((s) => s.items);
  const music = useMusic();
  const pwa = usePwa();
  const { set: setTheme, node: themeWave } = useSetTheme();

  useEffect(() => {
    if (open) {
      setQ("");
      setSel(0);
      setTimeout(() => input.current?.focus(), 30);
    }
  }, [open]);

  const items = useMemo<Item[]>(() => {
    const st = useHydra.getState();
    const go = (fn: () => void) => () => {
      close();
      fn();
    };
    const chat = (id: string | null) => {
      stopSpeaking();
      useView.getState().setView("chat");
      st.setActive(id);
    };
    const list: Item[] = [
      { id: "new", group: "Actions", label: "New conversation", icon: <Plus size={16} />, keywords: "chat start fresh", run: go(() => chat(null)) },
      { id: "call", group: "Actions", label: "Start a voice call", icon: <AudioLines size={16} />, keywords: "talk speak phone hands-free", run: go(() => useUI.getState().set({ calling: true })) },
      { id: "study", group: "Actions", label: "Open Study Mode", icon: <BookOpenText size={16} />, keywords: "pdf flashcards quiz notes", run: go(() => { useView.getState().setView("study"); useStudy.getState().setActive(null); }) },
      ...PILLARS.map((p) => ({ id: "go-" + p.id, group: "Actions", label: `Open ${p.label}`, icon: <p.icon size={16} />, keywords: "research report sources workspace mission agent plan task memory graph spaces", run: go(() => useView.getState().setView(p.id)) })),
      { id: "canvas", group: "Actions", label: "Open Canvas", icon: <PanelRight size={16} />, keywords: "documents write edit", run: go(() => useCanvas.getState().show(null)) },
      { id: "private", group: "Actions", label: "Start a private chat", icon: <EyeOff size={16} />, keywords: "incognito temporary", run: go(() => { stopSpeaking(); useView.getState().setView("chat"); st.newChat({ private: true }); }) },
      ...(["day", "night", "auto"] as const).map((m) => ({ id: "mode-" + m, group: "Themes", label: m === "auto" ? "Day and night: follow this device" : `Switch to ${m}`, icon: m === "day" ? <Sun size={16} /> : <Moon size={16} />, keywords: "light dark mode depth", run: go(() => setTimeout(() => setMode(m), 200)) })),
      { id: "persona-new", group: "Actions", label: "Create a persona", icon: <Wand2 size={16} />, keywords: "custom character builder", run: go(() => useUI.getState().openBuilder(null)) },
      { id: "memory", group: "Actions", label: "Quick memory list", hint: `${settings.memories?.length ?? 0} facts`, icon: <Brain size={16} />, keywords: "memory forget facts", run: go(() => useUI.getState().set({ memory: true })) },
      { id: "settings", group: "Actions", label: "Theme, voices & settings", icon: <Settings size={16} />, keywords: "preferences sound", run: go(() => useUI.getState().set({ settings: true })) },
      {
        id: "web",
        group: "Toggles",
        label: `Web search: ${settings.web === false ? "Off → Auto" : "Auto → Off"}`,
        icon: <Globe size={16} />,
        keywords: "internet browse search toggle",
        run: go(() => st.setSettings({ web: settings.web === false })),
      },
      {
        id: "council",
        group: "Toggles",
        label: `Council: ${({ auto: "auto", on: "all 3 heads", off: "off" } as const)[councilSetting(settings.council)]} → ${({ auto: "all 3 heads", on: "off", off: "auto" } as const)[councilSetting(settings.council)]}`,
        icon: <Swords size={16} />,
        keywords: "debate heads judge toggle",
        run: go(() => st.setSettings({ council: ({ auto: "on", on: "off", off: "auto" } as const)[councilSetting(settings.council)] })),
      },
      { id: "music", group: "Music", label: music.playing ? "Pause music" : "Play music", hint: TRACKS[music.track].name, icon: music.playing ? <Pause size={16} /> : <Play size={16} />, keywords: "soundtrack song", run: go(() => music.toggle()) },
      { id: "next", group: "Music", label: "Next track", icon: <SkipForward size={16} />, keywords: "music song skip", run: go(() => music.next()) },
      ...TRACKS.map((t, i) => ({ id: "track-" + t.id, group: "Music", label: `Play ${t.name}`, hint: t.mood, icon: <Music2 size={16} />, keywords: "music song track", run: go(() => { music.select(i); if (!useMusic.getState().playing) music.play(); }) })),
      ...allPersonas().map((p) => ({ id: "persona-" + p.id, group: "Personas", label: `Talk to ${p.name}`, hint: p.title, icon: <span className="text-base leading-none">{p.emoji}</span>, keywords: "persona character switch", run: go(() => { st.setSettings({ personaId: p.id }); chat(null); }) })),
      ...THEMES.map((t) => ({ id: "theme-" + t.id, group: "Themes", label: `${t.name} theme`, hint: t.tagline, icon: <Palette size={16} style={{ color: t.glow }} />, keywords: "skin colour color look", run: () => { close(); setTimeout(() => setTheme(t.id), 80); } })),
      ...LANGUAGES.map((l) => ({ id: "lang-" + l.id, group: "Language", label: `Reply in ${l.label}`, icon: <Languages size={16} />, keywords: "language hindi hinglish english", run: go(() => st.setSettings({ lang: l.id })) })),
      ...(pwa.canInstall && !pwa.installed ? [{ id: "install", group: "Actions", label: "Install Hydra as an app", icon: <Download size={16} />, keywords: "pwa home screen", run: go(() => void pwa.install()) }] : []),
      { id: "tour", group: "Actions", label: "Replay the tour", icon: <Sparkles size={16} />, keywords: "help guide", run: go(() => st.setSettings({ tourSeen: false })) },
      ...chats
        .filter((c) => c.messages.length)
        .slice(0, 40)
        .map((c) => ({ id: "chat-" + c.id, group: "Chats", label: c.title, icon: <MessageSquare size={16} />, keywords: c.messages.map((m) => m.content.slice(0, 200)).join(" "), run: go(() => chat(c.id)) })),
      ...lab.slice(0, 40).map((i) => ({
        id: "lab-" + i.id,
        group: i.kind === "doc" ? "Documents" : i.kind === "research" ? "Research" : "Missions",
        label: i.title,
        icon: <FileText size={16} />,
        run: go(() => {
          if (i.kind === "doc") return useCanvas.getState().show(i.id);
          useLab.setState(i.kind === "research" ? { activeResearch: i.id } : { activeMission: i.id });
          useView.getState().setView(i.kind === "research" ? "research" : "workspace");
        }),
      })),
      ...decks.slice(0, 20).map((d) => ({ id: "deck-" + d.id, group: "Study packs", label: d.title, hint: d.bestScore != null ? `best ${d.bestScore}%` : undefined, icon: <BookOpenText size={16} />, keywords: "study pack", run: go(() => { useView.getState().setView("study"); useStudy.getState().setActive(d.id); }) })),
    ];
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chats, decks, lab, settings, music.playing, music.track, pwa.canInstall, pwa.installed, open]);

  const results = useMemo(() => {
    const r = items.map((it) => ({ it, s: score(q, it) })).filter((x) => x.s > 0);
    if (q) r.sort((a, b) => b.s - a.s);
    return r.map((x) => x.it).slice(0, q ? 30 : 60);
  }, [items, q]);

  useEffect(() => setSel(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((s) => Math.min(results.length - 1, s + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((s) => Math.max(0, s - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      results[sel]?.run();
    } else if (e.key === "Escape") close();
  };

  let lastGroup = "";
  return (
    <>
      {themeWave}
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-[88] flex items-start justify-center bg-black/60 px-3 pt-[12vh] backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}>
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Command palette"
              onClick={(e) => e.stopPropagation()}
              initial={{ y: -16, opacity: 0, scale: 0.97 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: -10, opacity: 0, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
              className="w-full max-w-xl overflow-hidden rounded-3xl border border-glow/30 bg-abyss-1/95 shadow-[0_30px_100px_-20px_rgba(0,0,0,0.9),0_0_60px_-30px_var(--glow)]"
            >
              <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
                <Search size={18} className="text-glow" />
                <input
                  ref={input}
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={onKey}
                  placeholder="Search chats, personas, themes, music, actions…"
                  aria-label="Search commands"
                  className="flex-1 bg-transparent text-[16px] text-ink placeholder:text-ink-faint focus:outline-none sm:text-[15px]"
                />
                <kbd className="rounded-md border border-line px-1.5 py-0.5 font-mono text-[10px] text-ink-faint">Esc</kbd>
              </div>
              <div ref={listRef} className="max-h-[56vh] overflow-y-auto p-1.5">
                {results.length === 0 && <div className="px-4 py-10 text-center text-sm text-ink-faint">Nothing found for &quot;{q}&quot;</div>}
                {results.map((it, i) => {
                  const header = it.group !== lastGroup ? it.group : null;
                  lastGroup = it.group;
                  return (
                    <div key={it.id}>
                      {header && <div className="px-3 pb-1 pt-2.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-faint">{header}</div>}
                      <button
                        data-i={i}
                        onMouseMove={() => setSel(i)}
                        onClick={it.run}
                        className={clsx("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition", i === sel ? "bg-glow/12 text-ink" : "text-ink-dim")}
                      >
                        <span className={clsx("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", i === sel ? "bg-glow/20 text-glow" : "bg-white/5")}>{it.icon}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm">{it.label}</span>
                          {it.hint && <span className="block truncate text-[11px] text-ink-faint">{it.hint}</span>}
                        </span>
                        {i === sel && <CornerDownLeft size={14} className="text-glow" />}
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center gap-3 border-t border-line px-4 py-2 text-[10.5px] text-ink-faint">
                <span className="flex items-center gap-1">
                  <Command size={11} />K to open
                </span>
                <span>↑↓ to move</span>
                <span>↵ to run</span>
                <span className="ml-auto flex items-center gap-1">
                  <UserRound size={11} /> {results.length} results
                </span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
