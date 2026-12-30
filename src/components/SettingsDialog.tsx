"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Download, Cpu, Play, RotateCcw, Sparkles, Trash2, Volume2, X } from "lucide-react";
import clsx from "clsx";
import { Btn } from "./lab/bits";
import { download, useLab } from "@/lib/lab";
import { useStudy } from "@/lib/study";
import { eraseEverything } from "@/lib/sync";
import { toast } from "@/lib/toast";
import { useHydra } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { allPersonas } from "@/lib/personas";
import { AI_VOICES } from "@/lib/voices";
import { DepthSwitch, ThemeCards } from "./ThemePicker";
import { speak, stopSpeaking } from "@/lib/voice";

function Toggle({ on, onChange, label, sub }: { on: boolean; onChange: (v: boolean) => void; label: string; sub: string }) {
  return (
    <button onClick={() => onChange(!on)} className="flex w-full items-center gap-3 rounded-2xl px-1 py-2 text-left">
      <span className="flex-1">
        <span className="block text-sm text-ink">{label}</span>
        <span className="block text-xs text-ink-faint">{sub}</span>
      </span>
      <span className={clsx("relative h-6 w-11 shrink-0 rounded-full transition", on ? "bg-glow shadow-[0_0_14px_rgb(var(--glow-rgb)/0.6)]" : "bg-white/10")}>
        <span className={clsx("absolute top-1 h-4 w-4 rounded-full bg-[#fff] transition-all", on ? "left-6" : "left-1")} />
      </span>
    </button>
  );
}

export default function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const user = useAuth((s) => s.user);
  const settings = useHydra((s) => s.settings);
  const setSettings = useHydra((s) => s.setSettings);
  const [deviceVoices, setDeviceVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const load = () =>
      setDeviceVoices(window.speechSynthesis.getVoices().filter((v) => /^(en|hi)/i.test(v.lang)));
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, onClose]);

  const preview = (personaId: string) => {
    const p = allPersonas().find((x) => x.id === personaId)!;
    void speak(`Hi, I'm ${p.name}. ${p.title}. Ask me anything.`, `preview-${personaId}`, personaId);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => {
            stopSpeaking();
            onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Voices and settings"
            onClick={(e) => e.stopPropagation()}
            initial={{ y: 40, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 40, opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
            className="glass-strong max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-t-[32px] p-5 sm:rounded-[32px] sm:p-7"
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <div className="font-display text-xl font-semibold text-ink">Theme, voices & settings</div>
                <div className="text-xs text-ink-faint">Make Hydra look and sound the way you like</div>
              </div>
              <button
                onClick={() => {
                  stopSpeaking();
                  onClose();
                }}
                className="rounded-xl p-2 text-ink-dim hover:bg-white/5"
                aria-label="Close settings"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-faint">Theme</div>
            <div className="mb-3 max-w-xs">
              <DepthSwitch />
            </div>
            <ThemeCards />
            <div className="mb-2 mt-6 text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-faint">Voice</div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: "ai", icon: <Sparkles size={18} />, title: "Hydra AI voices", sub: "Natural, expressive (English)" },
                  { id: "device", icon: <Cpu size={18} />, title: "Device voices", sub: "Instant, offline, incl. Hindi" },
                ] as const
              ).map((o) => (
                <button
                  key={o.id}
                  onClick={() => setSettings({ voiceEngine: o.id })}
                  className={clsx(
                    "rounded-2xl border p-4 text-left transition",
                    settings.voiceEngine === o.id
                      ? "border-glow/60 bg-glow/10 shadow-[0_0_30px_-10px_rgb(var(--glow-rgb)/0.7)]"
                      : "border-line bg-white/[0.02] hover:border-glow/30",
                  )}
                >
                  <span className={clsx(settings.voiceEngine === o.id ? "text-glow" : "text-ink-dim")}>{o.icon}</span>
                  <div className="mt-2 text-sm font-medium text-ink">{o.title}</div>
                  <div className="text-xs text-ink-faint">{o.sub}</div>
                </button>
              ))}
            </div>

            {settings.voiceEngine === "ai" ? (
              <div className="mt-5 space-y-2">
                <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-faint">Voice per persona</div>
                {allPersonas().map((p) => {
                  const v = settings.aiVoice[p.id] ?? p.voice;
                  return (
                    <div key={p.id} className="flex items-center gap-3 rounded-2xl border border-line bg-white/[0.02] p-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl text-lg" style={{ background: p.color + "22" }}>
                        {p.emoji}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm text-ink">{p.name}</span>
                      <select
                        value={v}
                        onChange={(e) => setSettings({ aiVoice: { ...settings.aiVoice, [p.id]: e.target.value } })}
                        className="rounded-xl border border-line bg-abyss-2 px-2 py-1.5 text-xs text-ink outline-none focus:border-glow/50"
                        aria-label={`Voice for ${p.name}`}
                      >
                        {AI_VOICES.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.label} · {x.vibe}
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() => preview(p.id)}
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-glow/15 text-glow transition hover:bg-glow/25"
                        aria-label={`Preview ${p.name}'s voice`}
                      >
                        <Play size={14} fill="currentColor" />
                      </button>
                    </div>
                  );
                })}
                <p className="px-1 text-[11px] leading-relaxed text-ink-faint">
                  Hindi replies are read by your device&apos;s Hindi voice automatically. If AI voices are unavailable, Hydra falls back to device voices.
                </p>
              </div>
            ) : (
              <div className="mt-5">
                <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-faint">Device voice</div>
                <div className="flex gap-2">
                  <select
                    value={settings.deviceVoice ?? ""}
                    onChange={(e) => setSettings({ deviceVoice: e.target.value || null })}
                    className="flex-1 rounded-xl border border-line bg-abyss-2 px-3 py-2.5 text-sm text-ink outline-none focus:border-glow/50"
                    aria-label="Device voice"
                  >
                    <option value="">Automatic</option>
                    {deviceVoices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => preview(settings.personaId)}
                    className="flex items-center gap-1.5 rounded-xl bg-glow/15 px-3 text-sm text-glow hover:bg-glow/25"
                  >
                    <Volume2 size={15} /> Test
                  </button>
                </div>
              </div>
            )}

            <div className="mt-5">
              <div className="mb-1 flex justify-between text-sm">
                <span className="text-ink">Speaking speed</span>
                <span className="font-mono text-glow">{settings.rate.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.5}
                step={0.05}
                value={settings.rate}
                onChange={(e) => setSettings({ rate: Number(e.target.value) })}
                className="w-full accent-[var(--glow)]"
                aria-label="Speaking speed"
              />
            </div>

            <div className="mt-4 divide-y divide-line rounded-2xl border border-line bg-white/[0.02] px-3">
              <Toggle
                on={settings.autoSpeak}
                onChange={(v) => setSettings({ autoSpeak: v })}
                label="Read every reply aloud"
                sub="Voice questions are always answered out loud"
              />
              <Toggle on={settings.sound} onChange={(v) => setSettings({ sound: v })} label="Sound effects" sub="Bubbles, chimes and the deep-sea swell" />
              <Toggle
                on={settings.sound && settings.tapSounds !== false}
                onChange={(v) => setSettings(v ? { tapSounds: true, sound: true } : { tapSounds: false })}
                label="Button tap sounds"
                sub="A soft click every time you tap a button"
              />
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <button
                onClick={() => {
                  setSettings({ introSeen: false });
                  onClose();
                }}
                className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm text-ink-dim hover:bg-white/5 hover:text-ink"
              >
                <RotateCcw size={15} /> Replay intro
              </button>
              <button
                onClick={() => {
                  setSettings({ tourSeen: false });
                  onClose();
                }}
                className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm text-ink-dim hover:bg-white/5 hover:text-ink"
              >
                <Sparkles size={15} /> Replay tour
              </button>
              <button
                onClick={() => {
                  if (confirm(user ? "Delete all chats from your account, on every device? This can't be undone." : "Delete all chats on this device? This can't be undone.")) useHydra.setState({ chats: [], activeId: null });
                }}
                className="flex items-center gap-2 rounded-xl border border-danger/30 px-3 py-2 text-sm text-danger-soft hover:bg-danger/10"
              >
                <Trash2 size={15} /> Clear all chats
              </button>
            </div>

            <div className="mb-2 mt-6 text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-faint">Your data</div>
            <div className="flex flex-wrap gap-2">
              <Btn
                onClick={() => {
                  const { chats, settings: s, daily } = useHydra.getState();
                  const all = { exportedAt: new Date().toISOString(), chats: chats.filter((c) => !c.private), settings: s, usage: daily, studyPacks: useStudy.getState().decks, researchWorkspaceAndDocuments: useLab.getState().items };
                  download("hydra-my-data.json", JSON.stringify(all, null, 2), "application/json");
                }}
              >
                <Download size={15} /> Download my data
              </Btn>
              <Btn
                kind="danger"
                onClick={async () => {
                  if (!confirm(`Erase all chats, study packs, research, missions, documents, memories and progress ${user ? "from this device and your account, everywhere" : "on this device"}? This can't be undone.`)) return;
                  try {
                    await eraseEverything();
                    toast({ icon: "🧹", title: "Everything erased", body: user ? "Your sign-in still exists." : undefined }, 6000);
                  } catch (e) {
                    toast({ icon: "⚠️", title: "Not finished", body: (e as Error).message }, 9000);
                  }
                }}
              >
                <Trash2 size={15} /> Erase everything
              </Btn>
              <a href="/privacy" className="tap flex items-center px-2 text-sm text-ink-dim underline decoration-line underline-offset-4 hover:text-ink">
                How Hydra uses your data
              </a>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
