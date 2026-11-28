"use client";

import { useHydra } from "./store";

// Tiny synthesized sound design: no audio files needed.
let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function audioContext() {
  return ac();
}

function tone(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0, glideTo?: number) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export type Sfx = "send" | "done" | "error" | "click" | "enter" | "mic" | "tap" | "toggle" | "ring" | "hangup";

export function sfx(kind: Sfx) {
  const st = useHydra.getState().settings;
  if (!st.sound) return;
  const taps = st.tapSounds !== false;
  switch (kind) {
    case "tap": {
      // soft glassy tick, slightly different every time
      if (!taps) return;
      const f = 1500 + Math.random() * 500;
      tone(f, 0.06, "sine", 0.03);
      tone(f * 1.5, 0.05, "sine", 0.012, 0.012);
      break;
    }
    case "toggle":
      if (!taps) return;
      tone(880, 0.07, "triangle", 0.03);
      tone(1320, 0.09, "sine", 0.025, 0.05);
      break;
    case "ring": // call connecting
      for (let i = 0; i < 3; i++) {
        tone(660, 0.16, "sine", 0.05, i * 0.22);
        tone(990, 0.2, "sine", 0.035, i * 0.22 + 0.06);
      }
      tone(1320, 0.6, "sine", 0.04, 0.72);
      break;
    case "hangup":
      tone(660, 0.18, "sine", 0.05, 0, 440);
      tone(440, 0.3, "sine", 0.05, 0.16, 220);
      break;
    case "send": // rising bubble
      tone(420, 0.18, "sine", 0.06, 0, 880);
      tone(760, 0.12, "sine", 0.03, 0.06, 1200);
      break;
    case "done": // bioluminescent chime
      tone(988, 0.5, "sine", 0.035);
      tone(1318, 0.6, "sine", 0.025, 0.08);
      tone(1976, 0.7, "sine", 0.012, 0.16);
      break;
    case "error":
      tone(220, 0.3, "triangle", 0.05, 0, 140);
      break;
    case "click":
      if (taps) return; // the global tap sound already plays
      tone(1400, 0.05, "sine", 0.02);
      break;
    case "mic":
      tone(660, 0.1, "sine", 0.04);
      tone(990, 0.12, "sine", 0.035, 0.08);
      break;
    case "enter": {
      // deep-sea swell
      tone(55, 3.2, "sine", 0.12, 0, 41);
      tone(110, 2.6, "triangle", 0.03, 0.1, 82);
      tone(1760, 1.6, "sine", 0.012, 0.9, 2637);
      tone(2637, 1.8, "sine", 0.008, 1.3, 3520);
      break;
    }
  }
}
