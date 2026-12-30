"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import { Captions, CaptionsOff, Hand, Mic, MicOff, PhoneOff } from "lucide-react";
import clsx from "clsx";
import { useHydra } from "@/lib/store";
import { useLive } from "@/lib/live";
import { useChatEngine } from "@/lib/engine";
import { getPersona, LANGUAGES } from "@/lib/personas";
import { usePersonaColor, useTheme } from "@/lib/useTheme";
import { speak, speakable, stopSpeaking } from "@/lib/voice";
import { audioContext, beginMic, endMic, micErrorMessage, sfx } from "@/lib/sfx";
import { useMusic } from "@/lib/music";
import HudCorners from "./fx/HudCorners";

const HydraOrb = dynamic(() => import("./HydraOrb"), { ssr: false });

type CallState = "connecting" | "listening" | "hearing" | "transcribing" | "thinking" | "speaking" | "muted" | "error";

const LABEL: Record<CallState, string> = {
  connecting: "Connecting…",
  listening: "Listening…",
  hearing: "Listening…",
  transcribing: "Got it…",
  thinking: "Thinking…",
  speaking: "Speaking",
  muted: "Muted",
  error: "Mic unavailable",
};

// Voice-activity detection tuning
const START_MS = 140; // this much sound starts an utterance
const END_SILENCE_MS = 1150; // this much quiet after speech ends it
const MAX_UTTER_MS = 25_000;
const MIN_SPEECH_MS = 350;
// Whisper sometimes "hears" these in near-silence
const HALLUCINATIONS = /^(thank you\.?|thanks( for watching)?\.?|you\.?|bye\.?|\.|okay\.?|so\.?|उह|hmm\.?)$/i;

const vibrate = (ms: number | number[]) => {
  try {
    navigator.vibrate?.(ms);
  } catch {}
};

export default function VoiceCall({ onClose }: { onClose: () => void }) {
  const settings = useHydra((s) => s.settings);
  const chatPersona = useHydra((s) => s.chats.find((c) => c.id === s.activeId)?.personaId);
  const personaId = chatPersona ?? settings.personaId;
  const persona = getPersona(personaId);
  const personaColor = usePersonaColor(persona.color);
  const theme = useTheme();
  const level = useLive((s) => s.level);
  const { send, stop } = useChatEngine();

  const [state, setState] = useState<CallState>("connecting");
  const [heard, setHeard] = useState("");
  const [reply, setReply] = useState("");
  const [captions, setCaptions] = useState(true);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  // Goes up whenever the user takes over, so a late reply from an earlier turn is ignored.
  const turn = useRef(0);

  const stateRef = useRef<CallState>("connecting");
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const recStarted = useRef(0);
  const chunks = useRef<Blob[]>([]);
  const vad = useRef({ speaking: false, loudMs: 0, quietMs: 0, startedAt: 0, floor: 0.01, calib: [] as number[] });
  const raf = useRef(0);
  const closed = useRef(false);
  const replyId = useRef<string | null>(null);

  const go = useCallback((s: CallState) => {
    stateRef.current = s;
    setState(s);
    const live = useLive.getState();
    if (s === "listening" || s === "hearing") live.setMode("listening");
    else if (s === "thinking" || s === "transcribing") live.setMode("thinking");
  }, []);

  const stopRecorder = useCallback(() => {
    const rec = recRef.current;
    recRef.current = null;
    if (rec && rec.state !== "inactive") rec.stop();
  }, []);

  // ── recording one utterance ──
  const startRecorder = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) return;
    stopRecorder();
    const mime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
    const rec = new MediaRecorder(stream, { mimeType: mime });
    chunks.current = [];
    rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    rec.start(250);
    recRef.current = rec;
    recStarted.current = Date.now();
    vad.current.speaking = false;
    vad.current.loudMs = 0;
    vad.current.quietMs = 0;
  }, [stopRecorder]);

  const listen = useCallback(() => {
    if (closed.current) return;
    if (mutedRef.current) return go("muted");
    setHeard("");
    go("listening");
    startRecorder();
  }, [go, startRecorder]);

  const answer = useCallback(
    async (text: string) => {
      setHeard(text);
      setReply("");
      go("thinking");
      const mine = ++turn.current;
      const id = await send(text, { voice: true });
      if (closed.current || mine !== turn.current) return;
      const st = useHydra.getState();
      const chat = st.chats.find((c) => c.id === st.activeId);
      const msg = chat?.messages.find((m) => m.id === id);
      if (!msg?.content) {
        setReply(msg?.error ?? "Sorry, I couldn't answer that. Try again?");
        listen();
        return;
      }
      replyId.current = msg.id;
      go("speaking");
      vibrate(20);
      void speak(msg.content, msg.id, personaId);
    },
    [go, send, listen, personaId],
  );

  const finishUtterance = useCallback(async () => {
    const rec = recRef.current;
    if (!rec || rec.state === "inactive") return;
    const spokeMs = Date.now() - vad.current.startedAt;
    await new Promise<void>((resolve) => {
      rec.onstop = () => resolve();
      rec.stop();
    });
    recRef.current = null;
    if (closed.current) return;
    const blob = new Blob(chunks.current, { type: rec.mimeType });
    if (spokeMs < MIN_SPEECH_MS || blob.size < 3000) return listen();
    go("transcribing");
    vibrate(15);
    try {
      const fd = new FormData();
      fd.append("audio", blob, rec.mimeType.includes("webm") ? "speech.webm" : "speech.mp4");
      fd.append("lang", useHydra.getState().settings.lang);
      const res = await fetch("/api/transcribe", { method: "POST", body: fd });
      const j = await res.json();
      if (closed.current) return;
      if (!res.ok) {
        setReply(j.error ?? "Hydra couldn't hear that. Please say it again.");
        return listen();
      }
      const text = String(j.text ?? "").trim();
      if ( !text || HALLUCINATIONS.test(text)) return listen();
      await answer(text);
    } catch {
      listen();
    }
  }, [answer, go, listen]);

  const finishRef = useRef(finishUtterance);
  const listenRef = useRef(listen);
  useEffect(() => {
    finishRef.current = finishUtterance;
    listenRef.current = listen;
  });

  // ── start the call: mic + voice-activity loop (runs once per call) ──
  useEffect(() => {
    closed.current = false;
    const music = useMusic.getState();
    const musicWasPlaying = music.playing;
    if (musicWasPlaying) music.pause();
    sfx("ring");
    vibrate([30, 60, 30]);

    let cancelled = false;
    let micHeld = false;
    (async () => {
      try {
        beginMic();
        micHeld = true;
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        stream.getAudioTracks().forEach((t) => {
          t.onended = () => {
            if (closed.current) return;
            setError("The microphone was disconnected. End the call and start again.");
            go("error");
          };
        });
        const ctx = audioContext();
        if (!ctx) throw new Error("Audio unavailable");
        const an = ctx.createAnalyser();
        an.fftSize = 1024;
        ctx.createMediaStreamSource(stream).connect(an);
        const buf = new Float32Array(an.fftSize);
        let last = performance.now();
        const loop = (now: number) => {
          const dt = Math.min(100, now - last); // a hidden tab pauses this loop; don't count that as silence
          last = now;
          an.getFloatTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
          const rms = Math.sqrt(sum / buf.length);
          const v = vad.current;
          const s = stateRef.current;
          // learn the room's noise floor during the first second
          if (v.calib.length < 60) {
            v.calib.push(rms);
            v.floor = v.calib.reduce((a, b) => a + b, 0) / v.calib.length;
          }
          const threshold = Math.max(0.018, v.floor * 3.2);
          if (s === "listening" || s === "hearing") {
            useLive.getState().setLevel(Math.min(1, rms * 9));
            if (rms > threshold) {
              v.loudMs += dt;
              v.quietMs = 0;
              if (!v.speaking && v.loudMs > START_MS) {
                v.speaking = true;
                v.startedAt = Date.now() - v.loudMs;
                go("hearing");
              }
            } else {
              v.loudMs = Math.max(0, v.loudMs - dt);
              if (v.speaking) v.quietMs += dt;
            }
            if (v.speaking && (v.quietMs > END_SILENCE_MS || Date.now() - v.startedAt > MAX_UTTER_MS)) {
              v.speaking = false;
              void finishRef.current();
            }
            // keep recordings short while nobody is talking
            if (!v.speaking && recRef.current && Date.now() - recStarted.current > 20_000) {
              startRecorder();
            }
          }
          raf.current = requestAnimationFrame(loop);
        };
        raf.current = requestAnimationFrame(loop);
        setTimeout(() => !closed.current && listenRef.current(), 900);
      } catch (e) {
        setError(micErrorMessage(e));
        go("error");
      }
    })();

    const timer = setInterval(() => setSeconds((n) => n + 1), 1000);
    return () => {
      cancelled = true;
      closed.current = true;
      clearInterval(timer);
      cancelAnimationFrame(raf.current);
      try {
        recRef.current?.stop();
      } catch {}
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (micHeld) endMic();
      stopSpeaking();
      const l = useLive.getState();
      l.setLevel(0);
      l.setMode("idle");
      if (musicWasPlaying) useMusic.getState().play();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the phone's screen on during a call (a sleeping screen cuts the mic).
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let done = false;
    const hold = async () => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      try {
        const l = await navigator.wakeLock.request("screen");
        if (done) void l.release();
        else lock = l;
      } catch {} // e.g. low-power mode: the call still works
    };
    void hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, []);

  // ── when Hydra finishes speaking, listen again ──
  useEffect(
    () =>
      useLive.subscribe((s, prev) => {
        if (stateRef.current === "speaking" && prev.speakingMsgId && !s.speakingMsgId) {
          vibrate(10);
          listen();
        }
      }),
    [listen],
  );

  // live caption of Hydra's reply while it streams
  useEffect(
    () =>
      useHydra.subscribe((s) => {
        if (stateRef.current !== "thinking" && stateRef.current !== "speaking") return;
        const chat = s.chats.find((c) => c.id === s.activeId);
        const last = chat?.messages[chat.messages.length - 1];
        if (last?.role === "assistant") setReply(speakable(last.content));
      }),
    [],
  );

  const interrupt = () => {
    turn.current += 1;
    go("listening"); // leave "speaking" first, so the end-of-speech listener doesn't also restart the mic
    stop();
    stopSpeaking();
    vibrate(25);
    listen();
  };

  const toggleMute = () => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    streamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    const s = stateRef.current;
    if (!next) {
      if (s === "muted") listen();
    } else if (s === "listening" || s === "hearing") {
      stopRecorder();
      go("muted");
      useLive.getState().setLevel(0);
    } // while Hydra is answering, let it finish; the call stays muted afterwards
  };

  const hangUp = () => {
    sfx("hangup");
    vibrate(40);
    // Let go of the mic now, not after the closing animation.
    closed.current = true;
    stopRecorder();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    stopSpeaking();
    stop();
    onClose();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") hangUp();
      if (e.key === " " && stateRef.current === "speaking") {
        e.preventDefault();
        interrupt();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  const active = state === "hearing" || state === "speaking";
  const ringColor = state === "speaking" ? personaColor : state === "hearing" || state === "listening" ? theme.glow2 : theme.glow3;

  return (
    <motion.div
      className="night-scope fixed inset-0 z-[85] flex flex-col items-center overflow-hidden bg-abyss-0 text-ink"
      initial={{ opacity: 0, scale: 1.04 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      role="dialog"
      aria-label={`Voice call with ${persona.name}`}
    >
      {/* aurora backdrop that breathes with the voice */}
      <motion.div
        className="absolute inset-0"
        animate={{ opacity: 0.55 + level * 0.45 }}
        transition={{ duration: 0.12 }}
        style={{
          background: `radial-gradient(60% 45% at 50% 42%, ${ringColor}40, transparent 70%), radial-gradient(90% 70% at 50% 100%, rgb(var(--glow-rgb)/0.12), transparent 70%), var(--abyss-0)`,
        }}
      />
      <div className="scanlines pointer-events-none absolute inset-0" />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[34vh] overflow-hidden opacity-60"
        style={{ perspective: "520px", maskImage: "linear-gradient(to top, #000, transparent)", WebkitMaskImage: "linear-gradient(to top, #000, transparent)" }}
      >
        <div className="holo-grid absolute -left-1/2 -right-1/2 bottom-0 h-[260%]" style={{ transform: "rotateX(62deg)", transformOrigin: "50% 100%" }} />
      </div>

      {/* header */}
      <div className="relative z-10 flex w-full max-w-3xl items-center justify-between px-5 pt-[max(20px,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#4ade80] opacity-70" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#4ade80]" />
          </span>
          <span className="font-mono text-xs uppercase tracking-[0.25em] text-ink-dim">Live call · {mm}:{ss}</span>
        </div>
        <span className="rounded-full border border-line px-3 py-1 text-[11px] text-ink-faint">
          {LANGUAGES.find((l) => l.id === settings.lang)?.label}
        </span>
      </div>

      {/* the creature + reactive rings */}
      <div className="relative z-10 mt-4 flex w-full flex-1 flex-col items-center justify-center">
        <div className="relative flex items-center justify-center">
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="absolute rounded-full border"
              style={{ borderColor: ringColor, boxShadow: `0 0 30px ${ringColor}55` }}
              animate={{
                width: `calc(min(62vmin, 360px) + ${(i + 1) * 34 + level * 90 * (i + 1)}px)`,
                height: `calc(min(62vmin, 360px) + ${(i + 1) * 34 + level * 90 * (i + 1)}px)`,
                opacity: active ? 0.55 - i * 0.15 : 0.18 - i * 0.04,
              }}
              transition={{ duration: 0.12 }}
            />
          ))}
          <motion.button
            onClick={() => (state === "speaking" ? interrupt() : undefined)}
            className="relative h-[min(62vmin,360px)] w-[min(62vmin,360px)] rounded-full"
            style={{
              mixBlendMode: "screen",
              maskImage: "radial-gradient(circle closest-side, #000 66%, transparent 100%)",
              WebkitMaskImage: "radial-gradient(circle closest-side, #000 66%, transparent 100%)",
            }}
            aria-label={state === "speaking" ? "Tap to interrupt" : persona.name}
            animate={{ scale: 1 + level * 0.06 }}
            transition={{ duration: 0.1 }}
          >
            <HydraOrb accent={personaColor} />
          </motion.button>
        </div>

        <div className="mt-2 text-center">
          <div className="font-display text-2xl font-semibold" style={{ color: personaColor }}>
            {persona.emoji} {persona.name}
          </div>
          <AnimatePresence mode="wait">
            <motion.div
              key={state}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className={clsx("mt-1 text-sm uppercase tracking-[0.3em]", state === "muted" || state === "error" ? "text-[#fb923c]" : "shimmer")}
            >
              {LABEL[state]}
            </motion.div>
          </AnimatePresence>
          {/* live waveform */}
          <div className="mx-auto mt-3 flex h-8 items-center justify-center gap-[3px]">
            {Array.from({ length: 24 }).map((_, i) => (
              <span
                key={i}
                className="w-[3px] rounded-full"
                style={{
                  height: `${10 + (active ? Math.abs(Math.sin(i * 1.3 + seconds * 2 + level * 12)) * level * 90 : 0)}%`,
                  background: ringColor,
                  boxShadow: `0 0 6px ${ringColor}`,
                  transition: "height 90ms",
                }}
              />
            ))}
          </div>
        </div>

        {/* captions */}
        <div className="mt-4 w-full max-w-xl px-5">
          {error ? (
            <div className="rounded-2xl border border-[#fb923c]/40 bg-[#fb923c]/10 p-4 text-center text-sm text-[#fed7aa]">{error}</div>
          ) : (
            captions && (
              <div className="glass relative min-h-[92px] rounded-3xl p-4 text-center">
                <HudCorners size={12} inset={-2} />
                {heard && (
                  <div className="text-[13px] text-ink-dim">
                    <span className="text-[10px] uppercase tracking-[0.2em] text-[#cbb8ff]">You · </span>
                    {heard}
                  </div>
                )}
                <div className="mt-1.5 line-clamp-4 text-[15px] leading-relaxed text-ink">
                  {reply ? (
                    reply
                  ) : (
                    <span className="text-ink-faint">
                      {state === "listening" ? "Say anything… Hydra is listening. Pause when you're done." : state === "hearing" ? "…" : ""}
                    </span>
                  )}
                </div>
              </div>
            )
          )}
        </div>
      </div>

      {/* controls */}
      <div className="relative z-10 flex w-full max-w-md items-center justify-center gap-5 px-6 pb-[max(28px,env(safe-area-inset-bottom))] pt-6">
        <button
          onClick={() => setCaptions((v) => !v)}
          aria-pressed={captions}
          className="flex h-14 w-14 items-center justify-center rounded-full border border-line bg-white/5 text-ink-dim backdrop-blur transition hover:text-ink"
          aria-label={captions ? "Hide captions" : "Show captions"}
        >
          {captions ? <Captions size={22} /> : <CaptionsOff size={22} />}
        </button>
        <button
          onClick={toggleMute}
          aria-pressed={muted}
          className={clsx(
            "flex h-14 w-14 items-center justify-center rounded-full border backdrop-blur transition",
            muted ? "border-[#fb923c]/60 bg-[#fb923c]/20 text-[#fed7aa]" : "border-line bg-white/5 text-ink-dim hover:text-ink",
          )}
          aria-label={muted ? "Unmute" : "Mute"}
        >
          {muted ? <MicOff size={22} /> : <Mic size={22} />}
        </button>
        <motion.button
          whileTap={{ scale: 0.92 }}
          onClick={hangUp}
          className="flex h-16 w-16 items-center justify-center rounded-full bg-[#ef4444] text-white shadow-[0_0_40px_-6px_rgba(239,68,68,0.9)]"
          aria-label="End call"
        >
          <PhoneOff size={26} />
        </motion.button>
        <button
          onClick={interrupt}
          disabled={state !== "speaking" && state !== "thinking"}
          className="flex h-14 w-14 items-center justify-center rounded-full border border-line bg-white/5 text-ink-dim backdrop-blur transition hover:text-ink disabled:opacity-30"
          aria-label="Interrupt Hydra"
          title="Interrupt (Space)"
        >
          <Hand size={22} />
        </button>
      </div>
      <div className="relative z-10 -mt-3 px-4 pb-3 text-center text-[10.5px] tracking-[0.15em] text-ink-faint">
        Just talk · pause to send · tap Hydra or ✋ to interrupt · Esc to hang up
      </div>
    </motion.div>
  );
}
