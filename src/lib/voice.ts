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

let currentAudio: HTMLAudioElement | null = null;
let levelRaf = 0;

export function stopSpeaking() {
  if (currentAudio) {
    currentAudio.pause();
    URL.revokeObjectURL(currentAudio.src);
    currentAudio = null;
  }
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

function speakDevice(text: string, msgId: string) {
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
  u.onend = u.onerror = () => {
    cancelAnimationFrame(levelRaf);
    const l = useLive.getState();
    if (l.speakingMsgId === msgId) {
      l.setSpeaking(null);
      l.setLevel(0);
      l.setMode("idle");
    }
  };
  window.speechSynthesis.speak(u);
}

async function speakAi(text: string, msgId: string, voice: string) {
  const res = await fetch("/api/speak", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, voice }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "AI voice unavailable");
  const blob = await res.blob();
  if (useLive.getState().speakingMsgId !== msgId) return; // cancelled meanwhile
  const audio = new Audio(URL.createObjectURL(blob));
  audio.playbackRate = useHydra.getState().settings.rate;
  currentAudio = audio;

  const c = audioContext();
  if (c) {
    const src = c.createMediaElementSource(audio);
    const an = c.createAnalyser();
    an.fftSize = 256;
    src.connect(an);
    an.connect(c.destination);
    const data = new Uint8Array(an.frequencyBinCount);
    const tick = () => {
      an.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      useLive.getState().setLevel(Math.min(1, (sum / data.length / 255) * 2.4));
      levelRaf = requestAnimationFrame(tick);
    };
    tick();
  }
  useLive.getState().setMode("speaking");
  audio.onended = () => {
    if (currentAudio === audio) stopSpeaking();
  };
  await audio.play();
}

/** Speak a message with the persona's voice. Falls back to device voices automatically. */
export async function speak(markdown: string, msgId: string, personaId: string) {
  stopSpeaking();
  const text = speakable(markdown);
  if (!text) return;
  const { settings } = useHydra.getState();
  const live = useLive.getState();
  live.setSpeaking(msgId);
  live.setMode("speaking");

  // Orpheus voices are English; Hindi (Devanagari) goes to the device's Hindi voice.
  const useAi = settings.voiceEngine === "ai" && settings.lang !== "hi";
  if (useAi) {
    const voice = settings.aiVoice[personaId] ?? getPersona(personaId).voice;
    try {
      await speakAi(text, msgId, voice);
      return;
    } catch (e) {
      console.warn("AI voice failed, using device voice:", e);
    }
  }
  if (useLive.getState().speakingMsgId === msgId) speakDevice(text, msgId);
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
