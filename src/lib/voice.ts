"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useHydra } from "./store";
import { useLive } from "./live";
import { audioContext, beginMic, endMic, micErrorMessage, sfx } from "./sfx";
import { getPersona } from "./personas";

/** Turn Markdown into something pleasant to read aloud. */
export function speakable(md: string): string {
  return md
    .replace(/【[^】]*】/g, "")
    .replace(/\n---\n\*\*🗳️ Council notes:\*\*[\s\S]*$/, "")
    .replace(/```[\s\S]*?```/g, " (code shown on screen) ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\$\$[\s\S]*?\$\$/g, " (formula on screen) ")
    .replace(/!\[[^\]]*]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>#|]/g, "")
    .replace(/^\s*[-+]\s+/gm, "")
    .replace(/\n{2,}/g, ". ")
    .replace(/\s+/g, " ")
    .trim();
}

/*
 * Phones only let a page start sound from a tap, but an answer arrives seconds after the last one.
 * A player that has already played inside a tap stays allowed, so one player is unlocked on the
 * first tap and reused for every answer.
 */
let player: HTMLAudioElement | null = null;
let analyser: AnalyserNode | null = null;
let primed = false;
let levelRaf = 0;
let clipUrl: string | null = null;
let startTimer: ReturnType<typeof setTimeout> | undefined;
/** Set when the phone refused to play: starts the waiting answer. Must be called from a tap. */
let retry: (() => void) | null = null;
/** Goes up on every speak/stop, so a late result from an earlier one is ignored. */
let speech = 0;

class SoundBlocked extends Error {}

function getPlayer() {
  if (!player) {
    player = new Audio();
    player.setAttribute("playsinline", "");
  }
  return player;
}

/** 50 ms of silence, as a WAV file. */
function silence(): Blob {
  const samples = 400;
  const v = new DataView(new ArrayBuffer(44 + samples * 2));
  const str = (at: number, t: string) => [...t].forEach((ch, i) => v.setUint8(at + i, ch.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + samples * 2, true);
  str(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true);
  v.setUint32(28, 16000, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, samples * 2, true);
  return new Blob([v.buffer], { type: "audio/wav" });
}

const TAPS = ["touchend", "click", "keydown"] as const;
function prime() {
  if (primed || useLive.getState().speakingMsgId) return; // never cut off an answer
  const a = getPlayer();
  const url = URL.createObjectURL(silence());
  a.src = url;
  a.play()
    .then(() => {
      primed = true;
      for (const e of TAPS) window.removeEventListener(e, prime, true);
    })
    .catch(() => {}) // the next tap tries again
    .finally(() => URL.revokeObjectURL(url));
}
if (typeof window !== "undefined") for (const e of TAPS) window.addEventListener(e, prime, { capture: true, passive: true });

/** Plays an answer the phone refused to start by itself. Call it directly from a tap. */
export function playBlocked() {
  const r = retry;
  retry = null;
  r?.();
}

export function stopSpeaking() {
  speech += 1;
  retry = null;
  clearTimeout(startTimer);
  if (player) {
    player.onended = player.onerror = null;
    player.pause();
  }
  if (clipUrl) URL.revokeObjectURL(clipUrl);
  clipUrl = null;
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  cancelAnimationFrame(levelRaf);
  const l = useLive.getState();
  l.setSpeaking(null);
  l.setLevel(0);
  if (l.mode === "speaking") l.setMode("idle");
}

function pickDeviceVoice(lang: string, preferred: string | null): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  if (lang === "hi") return voices.find((v) => v.lang.toLowerCase().startsWith("hi")) ?? null;
  if (preferred) {
    const v = voices.find((x) => x.voiceURI === preferred);
    if (v) return v;
  }
  return voices.find((v) => v.lang.startsWith("en") && /natural|google|samantha|daniel/i.test(v.name)) ?? null;
}

function speakDevice(text: string, msgId: string, onBlocked?: () => void) {
  if (!("speechSynthesis" in window)) return stopSpeaking(); // otherwise a call would wait forever
  const { settings } = useHydra.getState();
  const u = new SpeechSynthesisUtterance(text);
  const v = pickDeviceVoice(settings.lang, settings.deviceVoice);
  if (v) {
    u.voice = v;
    u.lang = v.lang;
  } else if (settings.lang === "hi") u.lang = "hi-IN";
  u.rate = settings.rate;
  const live = useLive.getState();
  live.setSpeaking(msgId);
  live.setMode("speaking");
  // Device speech has no audio stream to analyse: animate a soft "talking" pulse instead.
  const tick = () => {
    useLive.getState().setLevel(0.3 + Math.abs(Math.sin(performance.now() / 120)) * 0.5);
    levelRaf = requestAnimationFrame(tick);
  };
  tick();
  const mine = speech;
  const blocked = () => {
    if (mine !== speech) return;
    if (!onBlocked) return stopSpeaking();
    speech += 1; // the cancelled attempt's own events no longer count
    clearTimeout(startTimer);
    window.speechSynthesis.cancel();
    cancelAnimationFrame(levelRaf);
    useLive.getState().setLevel(0);
    retry = () => speakDevice(text, msgId, onBlocked);
    onBlocked();
  };
  u.onstart = () => mine === speech && clearTimeout(startTimer);
  u.onend = () => mine === speech && stopSpeaking();
  u.onerror = (e) => {
    if (mine !== speech) return;
    if (e.error === "not-allowed") blocked();
    else stopSpeaking();
  };
  // iPhones drop blocked speech without any event, so silence counts as blocked.
  startTimer = setTimeout(blocked, 4000);
  window.speechSynthesis.speak(u);
}

/** Routes the player through the analyser (once: a player can only be connected one time). */
function connectPlayer(c: AudioContext) {
  if (analyser) return;
  analyser = c.createAnalyser();
  analyser.fftSize = 256;
  c.createMediaElementSource(getPlayer()).connect(analyser);
  analyser.connect(c.destination);
}

/** Starts the loaded clip. Throws SoundBlocked when the phone wants a tap first. */
async function playClip(mine: number) {
  const audio = getPlayer();
  const c = audioContext(); // also asks a paused audio engine to resume
  const started = audio.play(); // straight away, so a retry still counts as part of the tap
  started.catch(() => {}); // handled below; this only avoids an unhandled-rejection warning
  const onRefused = (e: unknown) => {
    if ((e as Error)?.name === "NotAllowedError") throw new SoundBlocked();
    throw e;
  };
  if (c && c.state !== "running") {
    // Opening the mic can pause the audio engine; the clip would then "play" silently.
    await Promise.race([c.resume().catch(() => {}), new Promise((r) => setTimeout(r, 800))]);
    if (mine !== speech) return;
    if ((c.state as AudioContextState) !== "running") {
      audio.pause();
      throw new SoundBlocked();
    }
  }
  await started.catch((e) => {
    if (mine === speech) onRefused(e);
  });
  if (mine !== speech) return;
  primed = true;
  const an = analyser;
  if (!an) return;
  const data = new Uint8Array(an.frequencyBinCount);
  cancelAnimationFrame(levelRaf);
  const tick = () => {
    an.getByteFrequencyData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i];
    useLive.getState().setLevel(Math.min(1, (sum / data.length / 255) * 2.4));
    levelRaf = requestAnimationFrame(tick);
  };
  tick();
}

async function speakAi(text: string, voice: string, mine: number) {
  const res = await fetch("/api/speak", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, voice }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "AI voice unavailable");
  const blob = await res.blob();
  if (mine !== speech) return; // cancelled meanwhile
  const audio = getPlayer();
  const c = audioContext();
  if (c) connectPlayer(c);
  clipUrl = URL.createObjectURL(blob);
  audio.src = clipUrl;
  audio.defaultPlaybackRate = audio.playbackRate = useHydra.getState().settings.rate;
  audio.onended = audio.onerror = () => mine === speech && stopSpeaking();
  await playClip(mine);
}

/**
 * Speak a message with the persona's voice. Falls back to device voices automatically.
 * `onBlocked` runs when the phone refuses to start sound: offer a button that calls playBlocked().
 */
export async function speak(markdown: string, msgId: string, personaId: string, onBlocked?: () => void) {
  stopSpeaking();
  const text = speakable(markdown);
  if (!text) return;
  const mine = speech;
  const { settings } = useHydra.getState();
  const live = useLive.getState();
  live.setSpeaking(msgId);
  live.setMode("speaking");

  // Orpheus voices are English; Hindi (Devanagari) goes to the device's Hindi voice.
  const useAi = settings.voiceEngine === "ai" && settings.lang !== "hi";
  if (useAi) {
    const voice = settings.aiVoice[personaId] ?? getPersona(personaId).voice;
    const failed = (e: unknown) => {
      if (mine !== speech) return;
      if (e instanceof SoundBlocked && onBlocked) {
        retry = () => void playClip(mine).catch(failed);
        return onBlocked();
      }
      console.warn("AI voice failed, using device voice:", e);
      if (player) player.onended = player.onerror = null;
      speakDevice(text, msgId, onBlocked);
    };
    await speakAi(text, voice, mine).catch(failed);
    return;
  }
  speakDevice(text, msgId, onBlocked);
}

/** Microphone recorder -> Whisper transcription, with a live level meter for the orb. */
export function useRecorder(onText: (t: string) => void) {
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef(0);
  const micHeld = useRef(false);

  const cleanup = useCallback(() => {
    if (micHeld.current) {
      micHeld.current = false;
      endMic();
    }
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    const l = useLive.getState();
    l.setLevel(0);
    if (l.mode === "listening") l.setMode("idle");
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const start = useCallback(async () => {
    setError(null);
    stopSpeaking();
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error("This browser can't record audio here."), { name: "Unsupported" });
      beginMic();
      micHeld.current = true;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
      const rec = new MediaRecorder(stream, { mimeType: mime });
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = async () => {
        cleanup();
        setRecording(false);
        const blob = new Blob(chunks, { type: mime });
        if (blob.size < 2000) return;
        setBusy(true);
        try {
          const fd = new FormData();
          fd.append("audio", blob, mime === "audio/webm" ? "speech.webm" : "speech.mp4");
          fd.append("lang", useHydra.getState().settings.lang);
          const res = await fetch("/api/transcribe", { method: "POST", body: fd });
          const j = await res.json();
          if (!res.ok) throw new Error(j.error ?? "Could not understand audio");
          if (j.text) onText(j.text);
        } catch (e) {
          setError(e instanceof Error ? e.message : "Transcription failed");
        } finally {
          setBusy(false);
        }
      };
      const c = audioContext();
      if (c) {
        const an = c.createAnalyser();
        an.fftSize = 256;
        c.createMediaStreamSource(stream).connect(an);
        const data = new Uint8Array(an.frequencyBinCount);
        const tick = () => {
          an.getByteFrequencyData(data);
          let s = 0;
          for (let i = 0; i < data.length; i++) s += data[i];
          useLive.getState().setLevel(Math.min(1, (s / data.length / 255) * 3));
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
      }
      useLive.getState().setMode("listening");
      sfx("mic");
      rec.start();
      recRef.current = rec;
      setRecording(true);
    } catch (e) {
      setError(micErrorMessage(e));
      cleanup();
    }
  }, [cleanup, onText]);

  const stop = useCallback(() => {
    if (recRef.current && recRef.current.state !== "inactive") recRef.current.stop();
  }, []);

  return { recording, busy, error, start, stop };
}
