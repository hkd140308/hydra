"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { audioContext } from "./sfx";

/**
 * Hydra's soundtrack: original music generated live with Web Audio (no audio files).
 * Each track is a small "score": chords, an arpeggio, bass, drums and sparkle bells,
 * scheduled a little ahead of time so it stays in rhythm.
 */

export interface Track {
  id: string;
  name: string;
  mood: string;
  bpm: number;
  chords: number[][]; // MIDI notes, one chord per bar
  pad: OscillatorType;
  padLevel: number;
  arp?: { pattern: number[]; wave: OscillatorType; level: number; octave: number; every: 1 | 2 };
  bass?: { wave: OscillatorType; level: number; rhythm: number[] }; // 16 steps, 1 = hit
  kick?: number[];
  snare?: number[];
  hat?: number[];
  bells?: number; // chance per step of a sparkle note
  rain?: number; // rain noise level
  filter: number; // pad brightness (Hz)
}

const S = (s: string) => s.split("").map((c) => (c === "x" ? 1 : 0));

export const TRACKS: Track[] = [
  {
    id: "abyss",
    name: "Abyss Drift",
    mood: "Deep, slow, floating",
    bpm: 66,
    chords: [
      [57, 60, 64, 71],
      [53, 57, 60, 67],
      [48, 55, 60, 64],
      [55, 59, 62, 69],
    ],
    pad: "sawtooth",
    padLevel: 0.05,
    bells: 0.12,
    filter: 900,
  },
  {
    id: "neon",
    name: "Neon Tide",
    mood: "Synthwave, driving",
    bpm: 100,
    chords: [
      [57, 60, 64],
      [53, 57, 60],
      [48, 52, 55],
      [55, 59, 62],
    ],
    pad: "sawtooth",
    padLevel: 0.035,
    arp: { pattern: [0, 1, 2, 1, 0, 2, 1, 2], wave: "square", level: 0.028, octave: 12, every: 2 },
    bass: { wave: "sawtooth", level: 0.09, rhythm: S("x.x.x.x.x.x.x.x.") },
    kick: S("x...x...x...x..."),
    snare: S("....x.......x..."),
    hat: S("..x...x...x...x."),
    filter: 1600,
  },
  {
    id: "bio",
    name: "Bioluminescence",
    mood: "Sparkling, dreamy",
    bpm: 84,
    chords: [
      [52, 59, 64, 66],
      [48, 55, 60, 64],
      [55, 62, 67, 69],
      [50, 57, 62, 64],
    ],
    pad: "triangle",
    padLevel: 0.05,
    arp: { pattern: [0, 2, 3, 1, 3, 2, 0, 3], wave: "sine", level: 0.05, octave: 24, every: 2 },
    bells: 0.18,
    filter: 2400,
  },
  {
    id: "pulse",
    name: "Leviathan Pulse",
    mood: "Dark, focused, cinematic",
    bpm: 92,
    chords: [
      [50, 53, 57],
      [46, 50, 53],
      [43, 46, 50],
      [45, 49, 52],
    ],
    pad: "sawtooth",
    padLevel: 0.04,
    bass: { wave: "sawtooth", level: 0.08, rhythm: S("xxxxxxxxxxxxxxxx") },
    kick: S("x.....x...x....."),
    hat: S("x.x.x.x.x.x.x.x."),
    bells: 0.04,
    filter: 1100,
  },
  {
    id: "monsoon",
    name: "Monsoon Lo-fi",
    mood: "Rainy, chill, study",
    bpm: 74,
    chords: [
      [53, 57, 60, 64],
      [52, 55, 59, 62],
      [50, 53, 57, 60],
      [48, 52, 55, 59],
    ],
    pad: "triangle",
    padLevel: 0.06,
    arp: { pattern: [3, 2, 1, 2, 0, 1, 2, 3], wave: "triangle", level: 0.035, octave: 12, every: 2 },
    bass: { wave: "sine", level: 0.12, rhythm: S("x.....x...x.....") },
    kick: S("x.........x....."),
    snare: S("....x.......x..."),
    hat: S("..x.x.x...x.x.xx"),
    rain: 0.035,
    filter: 1400,
  },
];

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// ───────────────────────── audio graph ─────────────────────────

interface Graph {
  ctx: AudioContext;
  master: GainNode; // user volume
  fade: GainNode; // play/pause fades
  bus: GainNode; // everything the music plays into
  analyser: AnalyserNode;
  noise: AudioBuffer;
}
let graph: Graph | null = null;

function getGraph(): Graph | null {
  if (graph) return graph;
  const ctx = audioContext();
  if (!ctx) return null;
  const master = ctx.createGain();
  const fade = ctx.createGain();
  fade.gain.value = 0;
  const bus = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 3;
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 64;
  // a simple space: filtered feedback echo
  const delay = ctx.createDelay(1);
  delay.delayTime.value = 0.33;
  const fb = ctx.createGain();
  fb.gain.value = 0.32;
  const damp = ctx.createBiquadFilter();
  damp.type = "lowpass";
  damp.frequency.value = 2200;
  const wet = ctx.createGain();
  wet.gain.value = 0.35;
  bus.connect(comp);
  bus.connect(delay);
  delay.connect(damp).connect(fb).connect(delay);
  damp.connect(wet).connect(comp);
  comp.connect(fade).connect(master).connect(analyser).connect(ctx.destination);
  // one second of white noise, reused for drums and rain
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  graph = { ctx, master, fade, bus, analyser, noise };
  return graph;
}

function env(g: GainNode, t: number, peak: number, attack: number, release: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
}

function voice(G: Graph, t: number, freq: number, wave: OscillatorType, peak: number, attack: number, release: number, cutoff: number, detune = 0) {
  const o = G.ctx.createOscillator();
  o.type = wave;
  o.frequency.value = freq;
  o.detune.value = detune;
  const f = G.ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = cutoff;
  const g = G.ctx.createGain();
  env(g, t, peak, attack, release);
  o.connect(f).connect(g).connect(G.bus);
  o.start(t);
  o.stop(t + attack + release + 0.05);
}

function noiseHit(G: Graph, t: number, type: BiquadFilterType, freq: number, peak: number, dur: number) {
  const s = G.ctx.createBufferSource();
  s.buffer = G.noise;
  const f = G.ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = G.ctx.createGain();
  env(g, t, peak, 0.003, dur);
  s.connect(f).connect(g).connect(G.bus);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.05);
}

function kick(G: Graph, t: number) {
  const o = G.ctx.createOscillator();
  o.frequency.setValueAtTime(140, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
  const g = G.ctx.createGain();
  env(g, t, 0.32, 0.004, 0.32);
  o.connect(g).connect(G.bus);
  o.start(t);
  o.stop(t + 0.4);
}

// ───────────────────────── sequencer ─────────────────────────

let timer: ReturnType<typeof setInterval> | null = null;
let rainSrc: AudioBufferSourceNode | null = null;
let step = 0;
let nextTime = 0;

function scheduleStep(G: Graph, tr: Track, i: number, t: number) {
  const spb = 60 / tr.bpm; // seconds per beat
  const bar = Math.floor(i / 16) % tr.chords.length;
  const s = i % 16;
  const chord = tr.chords[bar];

  if (s === 0) {
    // pad: the chord, softly detuned, swelling across the bar
    for (const n of chord) {
      voice(G, t, hz(n), tr.pad, tr.padLevel, spb * 1.2, spb * 3.4, tr.filter, -7);
      voice(G, t, hz(n), tr.pad, tr.padLevel * 0.7, spb * 1.2, spb * 3.4, tr.filter, 7);
    }
  }
  if (tr.arp && s % tr.arp.every === 0) {
    const k = tr.arp.pattern[(s / tr.arp.every) % tr.arp.pattern.length] % chord.length;
    voice(G, t, hz(chord[k] + tr.arp.octave), tr.arp.wave, tr.arp.level, 0.005, spb * 0.45, 3500);
  }
  if (tr.bass?.rhythm[s]) voice(G, t, hz(chord[0] - 12), tr.bass.wave, tr.bass.level, 0.006, spb * 0.22, 600);
  if (tr.kick?.[s]) kick(G, t);
  if (tr.snare?.[s]) noiseHit(G, t, "bandpass", 1800, 0.14, 0.16);
  if (tr.hat?.[s]) noiseHit(G, t, "highpass", 7500, 0.05, 0.04);
  if (tr.bells && Math.random() < tr.bells) {
    const n = chord[Math.floor(Math.random() * chord.length)] + 24 + (Math.random() < 0.3 ? 12 : 0);
    voice(G, t, hz(n), "sine", 0.035, 0.005, 1.6, 6000);
  }
}

function startLoop(tr: Track) {
  const G = getGraph();
  if (!G) return;
  stopLoop();
  step = 0;
  nextTime = G.ctx.currentTime + 0.08;
  const sixteenth = 60 / tr.bpm / 4;
  timer = setInterval(() => {
    while (nextTime < G.ctx.currentTime + 0.25) {
      scheduleStep(G, tr, step, nextTime);
      nextTime += sixteenth;
      step += 1;
    }
  }, 40);
  if (tr.rain) {
    rainSrc = G.ctx.createBufferSource();
    rainSrc.buffer = G.noise;
    rainSrc.loop = true;
    const f = G.ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 2600;
    f.Q.value = 0.4;
    const g = G.ctx.createGain();
    g.gain.value = tr.rain;
    rainSrc.connect(f).connect(g).connect(G.bus);
    rainSrc.start();
  }
}

function stopLoop() {
  if (timer) clearInterval(timer);
  timer = null;
  try {
    rainSrc?.stop();
  } catch {}
  rainSrc = null;
}

// ───────────────────────── public player state ─────────────────────────

interface MusicState {
  playing: boolean;
  track: number;
  volume: number; // 0..1
  /** has the visitor chosen sound at least once (for remembering across visits) */
  wantsMusic: boolean;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  select: (i: number) => void;
  setVolume: (v: number) => void;
}

const fadeTo = (v: number, secs: number) => {
  const G = getGraph();
  if (!G) return;
  const t = G.ctx.currentTime;
  G.fade.gain.cancelScheduledValues(t);
  G.fade.gain.setValueAtTime(G.fade.gain.value, t);
  G.fade.gain.linearRampToValueAtTime(v, t + secs);
};

let pauseTimer: ReturnType<typeof setTimeout> | null = null;

export const useMusic = create<MusicState>()(
  persist(
    (set, get) => ({
      playing: false,
      track: 0,
      volume: 0.55,
      wantsMusic: true,
      play: () => {
        const G = getGraph();
        if (!G) return;
        if (pauseTimer) clearTimeout(pauseTimer);
        G.master.gain.value = get().volume;
        if (!timer) startLoop(TRACKS[get().track]);
        fadeTo(1, 2.2);
        set({ playing: true, wantsMusic: true });
      },
      pause: () => {
        fadeTo(0, 0.8);
        if (pauseTimer) clearTimeout(pauseTimer);
        pauseTimer = setTimeout(stopLoop, 900);
        set({ playing: false, wantsMusic: false });
      },
      toggle: () => (get().playing ? get().pause() : get().play()),
      select: (i) => {
        const n = (i + TRACKS.length) % TRACKS.length;
        set({ track: n });
        if (get().playing) {
          fadeTo(0, 0.35);
          setTimeout(() => {
            startLoop(TRACKS[n]);
            fadeTo(1, 1.2);
          }, 380);
        }
      },
      next: () => get().select(get().track + 1),
      prev: () => get().select(get().track - 1),
      setVolume: (v) => {
        const G = getGraph();
        if (G) G.master.gain.setTargetAtTime(v, G.ctx.currentTime, 0.05);
        set({ volume: v });
      },
    }),
    {
      name: "hydra-music-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ track: s.track, volume: s.volume, wantsMusic: s.wantsMusic }),
    },
  ),
);

/** 0..1 levels for equalizer bars. */
export function musicLevels(bars: number): number[] {
  const G = graph;
  if (!G) return new Array(bars).fill(0);
  const data = new Uint8Array(G.analyser.frequencyBinCount);
  G.analyser.getByteFrequencyData(data);
  const out: number[] = [];
  const per = Math.floor(data.length / bars) || 1;
  for (let b = 0; b < bars; b++) {
    let s = 0;
    for (let k = 0; k < per; k++) s += data[b * per + k] ?? 0;
    out.push(Math.min(1, s / per / 200));
  }
  return out;
}

// ───────────────────────── the welcome sound ─────────────────────────

/**
 * Hydra awakens: a sub boom and rising whoosh, three dragon roars (left, centre, right:
 * one per head), then a shimmering chord. About 3.5 seconds.
 */
export function playWelcome() {
  const ctx = audioContext();
  if (!ctx) return;
  const out = ctx.createGain();
  out.gain.value = 0.9;
  const comp = ctx.createDynamicsCompressor();
  out.connect(comp).connect(ctx.destination);
  const t0 = ctx.currentTime + 0.05;
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  const osc = (type: OscillatorType, f0: number, f1: number, t: number, dur: number, peak: number, dest: AudioNode) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.08, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  };

  // 1. sub boom
  osc("sine", 90, 28, t0, 2.6, 0.9, out);
  osc("triangle", 180, 50, t0, 1.2, 0.25, out);

  // 2. rising whoosh (filtered noise sweeping up)
  const w = ctx.createBufferSource();
  w.buffer = noise;
  const wf = ctx.createBiquadFilter();
  wf.type = "bandpass";
  wf.Q.value = 1.2;
  wf.frequency.setValueAtTime(180, t0);
  wf.frequency.exponentialRampToValueAtTime(5200, t0 + 1.7);
  const wg = ctx.createGain();
  wg.gain.setValueAtTime(0.0001, t0);
  wg.gain.exponentialRampToValueAtTime(0.5, t0 + 1.5);
  wg.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.9);
  w.connect(wf).connect(wg).connect(out);
  w.start(t0);
  w.stop(t0 + 2);

  // 3. three roars: growling saw with a vowel-like filter, panned left / centre / right
  const roar = (t: number, pan: number, base: number) => {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 3;
    f.frequency.setValueAtTime(600, t);
    f.frequency.linearRampToValueAtTime(1100, t + 0.25);
    f.frequency.linearRampToValueAtTime(450, t + 0.9);
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i / 128) - 1;
      curve[i] = Math.tanh(x * 4);
    }
    shaper.curve = curve;
    const g = ctx.createGain();
    g.gain.value = 0.55;
    f.connect(shaper).connect(g).connect(p).connect(out);
    osc("sawtooth", base * 1.6, base * 0.8, t, 0.95, 0.5, f);
    osc("sawtooth", base * 1.62, base * 0.78, t, 0.95, 0.4, f);
    // breathy rasp
    const n = ctx.createBufferSource();
    n.buffer = noise;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(0.35, t + 0.06);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    n.connect(ng).connect(f);
    n.start(t, 0.3);
    n.stop(t + 1);
  };
  roar(t0 + 0.55, -0.75, 160); // Viper
  roar(t0 + 0.85, 0.75, 175); // Sprite
  roar(t0 + 1.2, 0, 120); // Leviathan, deepest, last

  // 4. impact + shimmering chord (A minor add 9)
  osc("sine", 70, 30, t0 + 1.75, 1.4, 0.7, out);
  for (const [i, m] of [57, 64, 69, 71, 72, 76].entries()) {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(400, t0 + 1.75);
    f.frequency.exponentialRampToValueAtTime(5000, t0 + 2.4);
    f.connect(out);
    osc("sawtooth", hz(m), hz(m), t0 + 1.75, 2.4, 0.06, f);
    osc("sine", hz(m + 24), hz(m + 24), t0 + 1.85 + i * 0.07, 1.6, 0.05, out);
  }
}
