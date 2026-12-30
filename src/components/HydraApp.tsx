"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { ArrowDown, ChevronRight, EyeOff } from "lucide-react";
import AbyssBackground from "./AbyssBackground";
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
import { ThemeApplier, useIsDay } from "./ThemePicker";
import PreviewPanel from "./PreviewPanel";
import { STORAGE_FULL_EVENT } from "@/lib/storage";
import { toast } from "@/lib/toast";
import { useMusic } from "@/lib/music";
import { DecodeText, Glare, useTilt } from "./fx/fx";
import { initView, useView } from "@/lib/view";
import { initAuth, useAuth } from "@/lib/auth";
import { useHydra, useActiveChat } from "@/lib/store";
import { useLive } from "@/lib/live";
import { useChatEngine } from "@/lib/engine";
import { getPersona } from "@/lib/personas";
import { usePersonaColor } from "@/lib/useTheme";
import { speak, stopSpeaking } from "@/lib/voice";

const HydraOrb = dynamic(() => import("./HydraOrb"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse rounded-full bg-glow/10 blur-2xl" />,
});

function StarterCard({ title, prompt, color, onClick }: { title: string; prompt: string; color: string; onClick: () => void }) {
  const tilt = useTilt<HTMLButtonElement>(10);
  return (
    <button
      ref={tilt}
      onClick={onClick}
      className="glass group relative h-full w-full overflow-hidden rounded-2xl p-4 text-left transition-colors hover:border-glow/40"
    >
      <Glare />
      <span
        className="pointer-events-none absolute -right-10 -top-10 h-24 w-24 rounded-full opacity-0 blur-2xl transition group-hover:opacity-50"
        style={{ background: color }}
      />
      <span className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-glow/50 to-transparent opacity-0 transition group-hover:opacity-100" />
      <div className="relative text-sm font-semibold text-ink" style={{ transform: "translateZ(30px)" }}>
        {title}
      </div>
      <div className="relative mt-1 line-clamp-2 text-xs leading-relaxed text-ink-faint" style={{ transform: "translateZ(18px)" }}>
        {prompt}
      </div>
    </button>
  );
}

const PILLAR_LINE = {
  research: "Reports with a quote behind every claim",
  workspace: "Approve a plan, then watch it get done",
  memory: "See and correct what Hydra knows",
} as const;

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? "Burning the midnight oil" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function HydraApp() {
  const settings = useHydra((s) => s.settings);
  const setSettings = useHydra((s) => s.setSettings);
  const chat = useActiveChat();
  const streamingChatId = useLive((s) => s.streamingChatId);
  const mode = useLive((s) => s.mode);
  const { send, regenerate, askAll, editAndResend, stop } = useChatEngine();
  const view = useView((s) => s.view);
  const day = useIsDay();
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
  /** measured layout: page width, creature size on the home screen, top bar height, resting place while chatting */
  const [box, setBox] = useState({ w: 0, home: 230, bar: 70, slotX: 0, slotY: 35 });
  const [orbReady, setOrbReady] = useState(false);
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

  // Where the creature goes: under the top bar on the home screen, in the bar's free space while chatting.
  useLayoutEffect(() => {
    const el = mainRef.current;
    const slot = document.getElementById("orb-slot");
    const bar = slot?.parentElement;
    if (!el || !slot || !bar) return;
    const measure = () => {
      const m = el.getBoundingClientRect(),
        s = slot.getBoundingClientRect();
      setBox({
        w: m.width,
        home: Math.round(Math.max(120, Math.min(250, m.width * 0.46, m.height * 0.3))),
        bar: bar.offsetHeight,
        slotX: s.left + s.width / 2 - m.left,
        slotY: s.top + s.height / 2 - m.top,
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    for (const x of [el, slot, bar]) ro.observe(x);
    return () => ro.disconnect();
  }, []);

  const personaId = chat?.personaId ?? settings.personaId;
  const persona = getPersona(personaId);
  const personaColor = usePersonaColor(persona.color);
  const messages = chat?.messages ?? [];
  const hasMessages = messages.length > 0;
  const busy = streamingChatId !== null;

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
  // Scenery belongs to arriving, not to reading: it stops once there is something to read.
  const calm = view !== "chat" || hasMessages;
  useEffect(() => {
    document.documentElement.dataset.calm = calm ? "1" : "0";
  }, [calm]);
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

  const statusText =
    mode === "listening" ? "Listening…" : mode === "thinking" ? "Thinking…" : mode === "streaming" ? "Answering…" : mode === "speaking" ? "Speaking…" : null;

  return (
    <MotionConfig reducedMotion="user">
    <div className="flex h-[100dvh] w-full overflow-hidden text-ink">
      <AbyssBackground />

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
      <aside className="glass hidden w-[290px] shrink-0 border-y-0 border-l-0 lg:block">
        <Sidebar onOpenSettings={() => setSettingsOpen(true)} />
      </aside>
      <AnimatePresence>
        {drawer && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawer(false)}
            />
            <motion.aside
              className="glass-strong fixed inset-y-0 left-0 z-50 w-[86vw] max-w-[320px] lg:hidden"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 34 }}
            >
              <Sidebar onClose={() => setDrawer(false)} onOpenSettings={() => setSettingsOpen(true)} onTokens={() => setHud(true)} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main column */}
      <main ref={mainRef} className="relative flex min-w-0 flex-1 flex-col">
        <TopBar onMenu={() => setDrawer(true)} onTokens={() => setHud(true)} />
        <div className="hud-line mx-3 sm:mx-5" />

        {view === "research" || view === "workspace" || view === "memory" ? (
          <div key={view} className="relative flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
            {view === "research" ? <ResearchView /> : view === "workspace" ? <WorkspaceView /> : <MemoryView />}
          </div>
        ) : view === "study" ? (
          <div
            className="relative flex-1 overflow-y-auto overflow-x-hidden"
            style={{
              maskImage: "linear-gradient(to bottom, transparent 0, #000 24px, #000 100%)",
              WebkitMaskImage: "linear-gradient(to bottom, transparent 0, #000 24px, #000 100%)",
            }}
          >
            <StudyView onAsk={askFromStudy} />
          </div>
        ) : (
          <>
        {/* The one orb: big on the welcome screen, compact while chatting */}
        <div ref={orbLayer} className="pointer-events-none absolute inset-0 z-10" style={{ mixBlendMode: day ? "multiply" : "screen" }}>
        <motion.div
          className="absolute"
          style={{ maskImage: "radial-gradient(circle closest-side at 50% 50%, #000 66%, transparent 100%)", WebkitMaskImage: "radial-gradient(circle closest-side at 50% 50%, #000 66%, transparent 100%)" }}
          initial={false}
          animate={
            hasMessages
              ? { left: box.slotX - 28, top: box.slotY - 28, width: 56, height: 56 }
              : { left: (box.w - box.home) / 2, top: box.bar, width: box.home, height: box.home }
          }
          transition={{ type: "spring", stiffness: 90, damping: 20 }}
        >
          {/* soft glow until the 3D creature's first frame is drawn */}
          <AnimatePresence>
            {!orbReady && (
              <motion.div
                className="absolute inset-[22%] animate-pulse rounded-full"
                style={{ background: "radial-gradient(circle, rgb(var(--glow-rgb)/0.55), rgb(var(--glow-rgb)/0.08) 55%, transparent 70%)" }}
                exit={{ opacity: 0, scale: 1.3 }}
                transition={{ duration: 0.6 }}
              />
            )}
          </AnimatePresence>
          {/* By day the glow is turned into ink: black becomes white, which multiplies away into the water. */}
          <div className="h-full w-full" style={day ? { filter: "brightness(0.6) invert(1) hue-rotate(180deg) saturate(2.4)" } : undefined}>
            {entered && <HydraOrb accent={personaColor} sparkles={!hasMessages} onReady={() => setOrbReady(true)} />}
          </div>
          <AnimatePresence>
            {sleeping && (
              <motion.div className="pointer-events-none absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                {[0, 1, 2].map((i) => (
                  <motion.span
                    key={i}
                    className="absolute font-display font-bold text-glow-soft"
                    style={{ left: "58%", top: "28%", fontSize: hasMessages ? 9 + i * 3 : 16 + i * 8, textShadow: "0 0 12px var(--glow)" }}
                    animate={{ x: [0, 18 + i * 10, 30 + i * 14], y: [0, -30 - i * 14, -60 - i * 20], opacity: [0, 1, 0] }}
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
        <AnimatePresence>
          {hasMessages && statusText && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              style={{ top: box.bar + 6 }}
              className="shimmer pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 text-[10px] uppercase tracking-[0.3em]"
            >
              {statusText}
            </motion.div>
          )}
        </AnimatePresence>

        <div
          ref={scroller}
          onScroll={onScroll}
          className="relative flex-1 overflow-y-auto overflow-x-hidden"
          style={{
            maskImage: "linear-gradient(to bottom, transparent 0, #000 56px, #000 calc(100% - 12px), transparent 100%)",
            WebkitMaskImage: "linear-gradient(to bottom, transparent 0, #000 56px, #000 calc(100% - 12px), transparent 100%)",
          }}
        >
          {!hasMessages ? (
            <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center px-4 pb-6" style={{ paddingTop: box.home + 6 }}>
              <div className="flex-1" />
              <motion.div
                key={persona.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
                className="text-center"
              >
                <DecodeText text={`${greeting()}, diver`.toUpperCase()} className="block font-mono text-xs tracking-[0.35em] text-ink-faint" />
                <h1 className="mt-3 font-display text-3xl font-semibold leading-tight sm:text-4xl">
                  <span className="text-ink">What shall </span>
                  <span className="hydra-title">{persona.name === "Hydra" ? "Hydra" : persona.name}</span>
                  <span className="text-ink"> uncover?</span>
                </h1>
                <p className="mx-auto mt-3 max-w-md text-sm text-ink-dim">
                  {persona.emoji} {persona.title}. Ask in English, Hinglish or हिन्दी, by typing or with your voice.
                </p>
                {authReady && !user && (
                  <button
                    onClick={() => openAuth("signup")}
                    className="mt-4 inline-flex items-center gap-2 rounded-full border border-glow/30 lg:[@media(max-height:820px)]:hidden bg-glow/10 px-4 py-1.5 text-xs text-[var(--glow-soft)] transition hover:border-glow/60 hover:bg-glow/15"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-glow shadow-[0_0_8px_var(--glow)]" />
                    Sign in to keep your chats on every device
                  </button>
                )}
              </motion.div>

              {chat?.private ? (
                <p className="panel mt-7 flex w-full items-start gap-3 p-4 text-sm leading-relaxed text-ink-dim">
                  <EyeOff size={18} className="mt-0.5 shrink-0 text-glow" />
                  <span>
                    <span className="font-semibold text-ink">Private chat.</span> It isn&apos;t saved, synced or used for memory, and Hydra won&apos;t see what it remembers about you. It disappears when you reload. Your messages still go to the AI provider to be answered.
                  </span>
                </p>
              ) : (
                <div className="mt-6 w-full divide-y divide-line border-y border-line md:grid md:grid-cols-3 md:divide-x md:divide-y-0">
                  {PILLARS.map((p) => (
                    <button key={p.id} onClick={() => useView.getState().setView(p.id)} className="group flex min-h-[60px] w-full items-center gap-4 px-1 py-3 text-left transition-colors hover:bg-white/5 md:items-start md:gap-3 md:px-4 md:py-4">
                      <p.icon size={21} className="shrink-0 text-glow" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-semibold text-ink">{p.label}</span>
                        <span className="block text-[13px] leading-snug text-ink-dim">{PILLAR_LINE[p.id]}</span>
                      </span>
                      <ChevronRight size={18} className="shrink-0 text-ink-faint transition-transform duration-150 group-hover:translate-x-0.5 md:hidden" />
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-6 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
                {persona.starters.map((s, i) => (
                  <motion.div
                    key={persona.id + s.title}
                    initial={{ opacity: 0, y: 16, rotateX: -12 }}
                    animate={{ opacity: 1, y: 0, rotateX: 0 }}
                    transition={{ delay: 0.15 + i * 0.07, type: "spring", stiffness: 160, damping: 18 }}
                  >
                    <StarterCard title={s.title} prompt={s.prompt} color={personaColor} onClick={() => handleSend(s.prompt, false)} />
                  </motion.div>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6 px-4 pb-8 pt-14 sm:px-6">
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
              className="glass absolute bottom-32 left-1/2 z-20 flex h-10 w-10 -translate-x-1/2 items-center justify-center rounded-full text-glow"
              aria-label="Scroll to latest"
            >
              <ArrowDown size={18} />
            </motion.button>
          )}
        </AnimatePresence>

        <div className="relative z-20 px-3 pb-3 pt-2 sm:px-5 sm:pb-5">
          <Composer onSend={handleSend} onStop={stop} onCall={() => setCalling(true)} busy={busy} personaId={personaId} />
        </div>
          </>
        )}
        <PhoneNav onMore={() => setDrawer(true)} />
      </main>

      {/* Token dashboard: side panel on wide screens, bottom sheet elsewhere */}
      <aside data-tour="tokens" className="glass hidden w-[330px] shrink-0 border-y-0 border-r-0 xl:block">
        <TokenHUD />
      </aside>
      <AnimatePresence>
        {hud && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm xl:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setHud(false)}
            />
            <motion.div
              className="glass-strong fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] rounded-t-[32px] sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[380px] sm:rounded-[32px] xl:hidden"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 300, damping: 32 }}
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
