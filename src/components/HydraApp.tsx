"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { ArrowDown, EyeOff } from "lucide-react";
import Sidebar from "./Sidebar";
import TopBar from "./TopBar";
import Composer from "./Composer";
import MessageItem from "./MessageItem";
import TokenHUD from "./TokenHUD";
import SettingsDialog from "./SettingsDialog";
import Intro from "./Intro";
import AuthDialog from "./AuthDialog";
import ResearchView from "./lab/ResearchView";
import WorkspaceView from "./lab/WorkspaceView";
import MemoryView from "./lab/MemoryView";
import CanvasPanel from "./lab/CanvasPanel";
import PhoneNav, { PILLARS } from "./PhoneNav";
import Onboarding from "./Onboarding";
import StudyView from "./study/StudyView";
import Tour from "./Tour";
import TapSounds from "./fx/TapSounds";
import VoiceCall from "./VoiceCall";
import PersonaBuilder from "./PersonaBuilder";
import MemoryDialog from "./MemoryDialog";
import Toasts from "./Toasts";
import CommandPalette from "./CommandPalette";
import { useUI } from "@/lib/ui";
import { initPwa } from "@/lib/pwa";
import { reactCreature } from "@/lib/live";
import "@/lib/customPersonas";
import { ThemeApplier } from "./ThemePicker";
import PreviewPanel from "./PreviewPanel";
import { STORAGE_FULL_EVENT } from "@/lib/storage";
import { toast } from "@/lib/toast";
import { useMusic } from "@/lib/music";
import { initView, useView } from "@/lib/view";
import { initAuth, useAuth } from "@/lib/auth";
import { useHydra, useActiveChat } from "@/lib/store";
import { useLive } from "@/lib/live";
import { useChatEngine } from "@/lib/engine";
import { getPersona } from "@/lib/personas";
import { speak, stopSpeaking } from "@/lib/voice";

const HydraOrb = dynamic(() => import("./HydraOrb"), { ssr: false });

const PILLAR_LINE = {
  research: "Reports with a quote behind every claim",
  workspace: "Approve a plan, then watch it get done",
  memory: "See and correct what Hydra knows",
} as const;

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function HydraApp() {
  const settings = useHydra((s) => s.settings);
  const setSettings = useHydra((s) => s.setSettings);
  const chat = useActiveChat();
  const streamingChatId = useLive((s) => s.streamingChatId);
  const { send, regenerate, askAll, editAndResend, stop } = useChatEngine();
  const view = useView((s) => s.view);
  const user = useAuth((s) => s.user);
  const authReady = useAuth((s) => s.ready);
  const openAuth = useAuth((s) => s.openAuth);

  const [drawer, setDrawer] = useState(false);
  const [hud, setHud] = useState(false);
  const settingsOpen = useUI((s) => s.settings);
  const setSettingsOpen = (v: boolean) => useUI.getState().set({ settings: v });
  const [stuck, setStuck] = useState(true);
  const scroller = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const orbLayer = useRef<HTMLDivElement>(null);
  /** measured layout: page width, creature size and place on the home screen, top bar height, resting place while chatting */
  const [box, setBox] = useState({ w: 0, home: 200, homeY: 80, bar: 56, slotX: 0, slotY: 28 });
  const [orbReady, setOrbReady] = useState(false);
  const placed = useRef(false); // no travelling until the creature has been seen once
  // The welcome sequence plays on every visit (browsers only allow sound after a click).
  const [entered, setEntered] = useState(false);
  const calling = useUI((s) => s.calling);
  const setCalling = (v: boolean) => useUI.getState().set({ calling: v });
  const memoryOpen = useUI((s) => s.memory);
  const builder = useUI((s) => s.personaBuilder);
  const sleeping = useLive((s) => s.sleeping);

  // Hydra dozes off after 2 minutes with nothing happening, and wakes when you come back.
  useEffect(() => {
    let last = Date.now();
    const wake = () => {
      last = Date.now();
      if (useLive.getState().sleeping) {
        useLive.setState({ sleeping: false });
        reactCreature("wake");
      }
    };
    const id = setInterval(() => {
      const l = useLive.getState();
      if (l.mode !== "idle" || l.streamingChatId || l.speakingMsgId) last = Date.now();
      else if (!l.sleeping && Date.now() - last > 120_000) useLive.setState({ sleeping: true });
    }, 2000);
    const evs = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    evs.forEach((e) => window.addEventListener(e, wake, { passive: true }));
    return () => {
      clearInterval(id);
      evs.forEach((e) => window.removeEventListener(e, wake));
    };
  }, []);
  useEffect(() => {
    if (!settings.introSeen) setEntered(false); // "Replay intro" in settings
  }, [settings.introSeen]);

  const personaId = chat?.personaId ?? settings.personaId;
  const persona = getPersona(personaId);
  const messages = chat?.messages ?? [];
  const hasMessages = messages.length > 0;
  const busy = streamingChatId !== null;

  // Where the creature goes: above the greeting on the home screen, beside the persona's name while chatting.
  useLayoutEffect(() => {
    const el = mainRef.current;
    const slot = document.getElementById("orb-slot");
    const bar = slot?.parentElement;
    if (!el || !slot || !bar) return;
    const home = document.getElementById("orb-home");
    const measure = () => {
      const m = el.getBoundingClientRect(),
        s = slot.getBoundingClientRect();
      setBox((b) => ({
        w: m.width,
        home: Math.round(Math.max(110, Math.min(210, m.width * 0.44, m.height * 0.24))),
        homeY: home ? home.getBoundingClientRect().top - m.top + (scroller.current?.scrollTop ?? 0) : b.homeY,
        bar: bar.offsetHeight,
        slotX: s.left + s.width / 2 - m.left,
        slotY: s.top + s.height / 2 - m.top,
      }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    for (const x of [el, slot, bar, ...(home ? [home, ...Array.from(home.parentElement!.children)] : [])]) ro.observe(x);
    return () => ro.disconnect();
  }, [hasMessages, view, chat?.private]);

  // ── auto-scroll while streaming, unless the user scrolled up ──
  const lastLen = messages[messages.length - 1]?.content.length ?? 0;
  useEffect(() => {
    const el = scroller.current;
    if (el && stuck && messages.length) el.scrollTo({ top: el.scrollHeight, behavior: busy ? "auto" : "smooth" });
  }, [messages.length, lastLen, stuck, busy]);

  // On the home screen the creature is part of the page: it scrolls away and slides under the top bar.
  const placeOrb = useCallback(() => {
    const layer = orbLayer.current;
    if (!layer) return;
    const y = hasMessages ? 0 : (scroller.current?.scrollTop ?? 0);
    layer.style.transform = y ? `translateY(${-y}px)` : "";
    layer.style.clipPath = y ? `inset(${box.bar + y}px 0 0 0)` : "";
  }, [hasMessages, box.bar]);
  useLayoutEffect(placeOrb, [placeOrb, view]);

  // A fresh (empty) conversation always starts at the top.
  useEffect(() => {
    if (!hasMessages) scroller.current?.scrollTo({ top: 0 });
  }, [chat?.id, hasMessages]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    placeOrb();
    setStuck(el.scrollHeight - el.scrollTop - el.clientHeight < 80);
  };

  const handleSend = useCallback(
    async (text: string, viaVoice: boolean) => {
      stopSpeaking();
      setStuck(true);
      const replyId = await send(text);
      const st = useHydra.getState();
      const c = st.chats.find((x) => x.id === st.activeId);
      const reply = c?.messages.find((m) => m.id === replyId);
      if (reply?.content && (viaVoice || st.settings.autoSpeak)) void speak(reply.content, reply.id, c!.personaId);
    },
    [send],
  );

  useEffect(() => initAuth(), []);
  useEffect(() => initView(), []);
  useEffect(() => {
    const full = () =>
      toast({ icon: "💾", title: "This device's storage is full", body: "New messages may not be saved here. Export or delete old chats to make room." }, 9000);
    window.addEventListener(STORAGE_FULL_EVENT, full);
    return () => window.removeEventListener(STORAGE_FULL_EVENT, full);
  }, []);
  useEffect(() => {
    initPwa();
    // app shortcuts: /?new=1, /?call=1, /?study=1
    const q = new URLSearchParams(location.search);
    if (q.has("study")) useView.getState().setView("study");
    if (q.has("new")) useHydra.getState().setActive(null);
    if (q.has("call")) setTimeout(() => useUI.getState().set({ calling: true }), 2500);
  }, []);

  // From a study pack: open a fresh chat with the Professor about it.
  const askFromStudy = useCallback(
    (text: string) => {
      useView.getState().setView("chat");
      useHydra.getState().setSettings({ personaId: "professor" });
      useHydra.getState().setActive(null);
      void handleSend(text, false);
    },
    [handleSend],
  );

  // ── keyboard shortcuts ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        useUI.getState().set({ palette: !useUI.getState().palette });
      } else if (e.key === "Escape") {
        if (useLive.getState().streamingChatId) stop();
        stopSpeaking();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stop]);

  // Phones: pressing a button while typing closes the keyboard, the page moves, and the button slides out from
  // under the finger before the tap counts. So the field keeps focus until the tap has landed.
  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    let field: HTMLElement | null = null;
    const down = (e: MouseEvent) => {
      const active = document.activeElement as HTMLElement | null;
      field = active?.matches("textarea, input") && (e.target as Element).closest?.("button") ? active : null;
      if (field) e.preventDefault();
    };
    const click = () => {
      if (field && document.activeElement === field) field.blur();
      field = null;
    };
    document.addEventListener("mousedown", down);
    document.addEventListener("click", click);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("click", click);
    };
  }, []);

  // Beside the chat on wide screens, a sheet everywhere else.
  const usageOpen = !!settings.usagePanel;
  const toggleUsage = () => {
    if (window.matchMedia("(min-width: 1280px)").matches) setSettings({ usagePanel: !usageOpen });
    else setHud(true);
  };
  const composer = <Composer onSend={handleSend} onStop={stop} onCall={() => setCalling(true)} busy={busy} personaId={personaId} />;

  return (
    <MotionConfig reducedMotion="user">
    <div className="flex h-[100dvh] w-full overflow-hidden text-ink">
      <AnimatePresence>
        {!entered && (
          <Intro
            returning={!!settings.introSeen}
            onEnter={(withSound) => {
              setEntered(true);
              setSettings({ introSeen: true, ...(withSound ? { sound: true } : {}) });
              if (withSound && useMusic.getState().wantsMusic) useMusic.getState().play();
            }}
          />
        )}
      </AnimatePresence>

      {/* Sidebar: fixed on desktop, drawer on mobile */}
      <aside className="hidden w-[272px] shrink-0 border-r border-line bg-abyss-1 lg:block">
        <Sidebar onOpenSettings={() => setSettingsOpen(true)} />
      </aside>
      <AnimatePresence>
        {drawer && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-black/45 lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawer(false)}
            />
            <motion.aside
              className="fixed inset-y-0 left-0 z-50 w-[86vw] max-w-[320px] border-r border-line bg-abyss-1 pt-[env(safe-area-inset-top)] lg:hidden"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
            >
              <Sidebar onClose={() => setDrawer(false)} onOpenSettings={() => setSettingsOpen(true)} onTokens={() => setHud(true)} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main column */}
      <main ref={mainRef} className="relative flex min-w-0 flex-1 flex-col">
        <TopBar onMenu={() => setDrawer(true)} onTokens={toggleUsage} docked={view === "chat" && hasMessages} />

        {view === "research" || view === "workspace" || view === "memory" ? (
          <div key={view} className="relative flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
            {view === "research" ? <ResearchView /> : view === "workspace" ? <WorkspaceView /> : <MemoryView />}
          </div>
        ) : view === "study" ? (
          <div
            className="relative flex-1 overflow-y-auto overflow-x-hidden overscroll-contain"
          >
            <StudyView onAsk={askFromStudy} />
          </div>
        ) : (
          <>
        {/* The one creature: large on the home screen, beside the persona's name while chatting */}
        <div ref={orbLayer} className={`pointer-events-none absolute inset-0 ${hasMessages ? "z-30" : "z-10"}`}>
          <motion.div
            className="absolute"
            initial={false}
            animate={
              hasMessages
                ? { left: box.slotX - 24, top: box.slotY - 26, width: 48, height: 48 }
                : { left: (box.w - box.home) / 2, top: box.homeY, width: box.home, height: box.home }
            }
            transition={placed.current ? { duration: 0.5, ease: [0.77, 0, 0.175, 1] } : { duration: 0 }}
          >
            <div className="h-full w-full transition-opacity duration-500" style={{ opacity: orbReady ? 1 : 0 }}>
              {entered && <HydraOrb shadow={!hasMessages} onReady={() => { placed.current = true; setOrbReady(true); }} />}
            </div>
            <AnimatePresence>
              {sleeping && (
                <motion.div className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  {[0, 1, 2].map((i) => (
                    <motion.span
                      key={i}
                      className="absolute font-display font-semibold text-ink-faint"
                      style={{ left: "62%", top: "28%", fontSize: hasMessages ? 9 + i * 2 : 15 + i * 6 }}
                      animate={{ x: [0, 12 + i * 8, 22 + i * 10], y: [0, -20 - i * 10, -40 - i * 14], opacity: [0, 1, 0] }}
                      transition={{ duration: 3, repeat: Infinity, delay: i * 0.9, ease: "easeOut" }}
                    >
                      z
                    </motion.span>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>

        <div ref={scroller} onScroll={onScroll} className="relative flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
          {!hasMessages ? (
            <div className="mx-auto flex min-h-full w-full max-w-[46rem] flex-col px-4 sm:justify-center sm:px-6 sm:py-6">
              <div id="orb-home" aria-hidden className="mt-4 shrink-0 sm:mt-0" style={{ height: box.home }} />
              <div className="mt-2 text-center">
                <h1 className="font-display text-[1.75rem] font-semibold leading-[1.15] text-ink sm:text-[2.25rem]">{greeting()}. What&apos;s the question?</h1>
                <p className="mt-2 text-[15px] text-ink-dim">
                  {persona.id !== "hydra" && <>{persona.name} is here. </>}Ask in English, Hinglish or हिन्दी.
                </p>
              </div>

              <div className="sticky bottom-0 order-last -mx-4 mt-auto bg-abyss-0 px-4 pb-3 pt-3 sm:static sm:order-none sm:mx-0 sm:mt-7 sm:px-0 sm:py-0">{composer}</div>

              {chat?.private ? (
                <p className="mt-5 flex w-full items-start gap-3 rounded-2xl bg-abyss-2 p-4 text-[15px] leading-relaxed text-ink-dim">
                  <EyeOff size={18} className="mt-1 shrink-0 text-ink" />
                  <span>
                    <span className="font-semibold text-ink">Private chat.</span> It isn&apos;t saved, synced or used for memory, and Hydra won&apos;t see what it remembers about you. It disappears when you reload. Your messages still go to the AI provider to be answered.
                  </span>
                </p>
              ) : (
                <>
                  <ul aria-label="Questions to start with" className="mt-6 grid grid-cols-1 gap-x-3 sm:mt-5 sm:grid-cols-2">
                    {persona.starters.map((s) => (
                      <li key={s.title}>
                        <button onClick={() => handleSend(s.prompt, false)} className="press w-full rounded-xl px-3 py-2.5 text-left hover:bg-abyss-2">
                          <span className="block text-[15px] font-medium text-ink">{s.title}</span>
                          <span className="block truncate text-sm text-ink-faint">{s.prompt}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <ul aria-label="More than chat" className="mb-4 mt-3 grid grid-cols-1 border-t border-line pt-3 sm:mb-0 sm:grid-cols-3 sm:gap-x-3">
                    {PILLARS.map((p) => (
                      <li key={p.id}>
                        <button onClick={() => useView.getState().setView(p.id)} className="press flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-abyss-2">
                          <p.icon size={18} className="mt-[3px] shrink-0 text-ink-dim" />
                          <span>
                            <span className="block text-[15px] font-medium text-ink">{p.label}</span>
                            <span className="block text-sm leading-snug text-ink-faint">{PILLAR_LINE[p.id]}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {authReady && !user && (
                    <button onClick={() => openAuth("signup")} className="tap mx-auto mb-4 flex items-center px-3 text-sm text-glow underline underline-offset-4 lg:hidden">
                      Sign in to keep your chats on every device
                    </button>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="mx-auto max-w-[46rem] space-y-8 px-4 pb-10 pt-6 sm:px-6 sm:pt-8">
              {messages.map((m, i) => (
                <MessageItem
                  key={m.id}
                  msg={m}
                  question={m.role === "assistant" ? (messages.slice(0, i).findLast((x) => x.role === "user")?.content ?? "") : ""}
                  personaId={chat!.personaId}
                  streaming={busy && streamingChatId === chat!.id && i === messages.length - 1 && m.role === "assistant"}
                  onRegenerate={() => chat && !busy && regenerate(chat.id, m.id)}
                  onAskAll={
                    !busy && i === messages.length - 1 && m.role === "assistant" && !m.council && !m.error && m.content.trim()
                      ? () => {
                          setStuck(true);
                          void askAll(chat!.id);
                        }
                      : undefined
                  }
                  onEdit={(t) => chat && !busy && editAndResend(chat.id, m.id, t)}
                />
              ))}
            </div>
          )}
        </div>

        <AnimatePresence>
          {hasMessages && !stuck && (
            <motion.button
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              onClick={() => setStuck(true)}
              className="press absolute bottom-36 left-1/2 z-20 -ml-5 flex h-10 w-10 items-center justify-center rounded-full border border-line bg-[var(--panel)] text-ink shadow-pop"
              aria-label="Scroll to latest"
            >
              <ArrowDown size={18} />
            </motion.button>
          )}
        </AnimatePresence>

        {hasMessages && <div className="relative z-20 px-3 pb-3 sm:px-6 sm:pb-4">{composer}</div>}
          </>
        )}
        <PhoneNav onMore={() => setDrawer(true)} />
      </main>

      {/* Token dashboard: side panel on wide screens, bottom sheet elsewhere */}
      {usageOpen && (
        <aside className="hidden w-[304px] shrink-0 border-l border-line bg-abyss-1 xl:block">
          <TokenHUD onClose={() => setSettings({ usagePanel: false })} />
        </aside>
      )}
      <AnimatePresence>
        {hud && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-black/45 xl:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setHud(false)}
            />
            <motion.div
              className="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] border border-line bg-abyss-1 pb-[env(safe-area-inset-bottom)] shadow-pop rounded-t-3xl sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[380px] sm:rounded-3xl xl:hidden"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ duration: 0.32, ease: [0.32, 0.72, 0, 1] }}
            >
              <div className="mx-auto mt-2 h-1.5 w-12 rounded-full bg-white/15 sm:hidden" />
              <div className="max-h-[calc(85dvh-14px)] overflow-y-auto">
                <TokenHUD onClose={() => setHud(false)} />
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <AnimatePresence>{calling && <VoiceCall onClose={() => setCalling(false)} />}</AnimatePresence>
      <PersonaBuilder open={builder.open} editId={builder.editId} onClose={() => useUI.getState().set({ personaBuilder: { open: false, editId: null } })} />
      <MemoryDialog open={memoryOpen} onClose={() => useUI.getState().set({ memory: false })} />
      <Toasts />
      <CommandPalette />
      <AuthDialog />
      <TapSounds />
      <ThemeApplier />
      <CanvasPanel />
      <PreviewPanel />
      <AnimatePresence>
        {entered && !settings.tourSeen && !settings.onboarded && (
          <Onboarding
            key="onboarding"
            onDone={(tour) => {
              if (!tour) setSettings({ tourSeen: true });
            }}
          />
        )}
        {entered && !settings.tourSeen && settings.onboarded && <Tour onDone={() => setSettings({ tourSeen: true })} />}
      </AnimatePresence>
    </div>
    </MotionConfig>
  );
}
