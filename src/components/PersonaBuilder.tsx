"use client";

import { inkOf } from "@/lib/theme";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Play, Trash2, X } from "lucide-react";
import clsx from "clsx";
import { uid, useHydra } from "@/lib/store";
import { forget } from "@/lib/merge";
import { PERSONA_COLORS, PERSONA_EMOJIS, PERSONA_TEMPLATES } from "@/lib/customPersonas";
import { AI_VOICES } from "@/lib/voices";
import { speak, stopSpeaking } from "@/lib/voice";

const NONE: never[] = [];

/** Create or edit your own persona: name, look, personality and voice. */
export default function PersonaBuilder({ open, editId, onClose }: { open: boolean; editId: string | null; onClose: () => void }) {
  const list = (useHydra((s) => s.settings.customPersonas) ?? NONE);
  const setSettings = useHydra((s) => s.setSettings);
  const existing = list.find((p) => p.id === editId) ?? null;
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [emoji, setEmoji] = useState("✨");
  const [personality, setPersonality] = useState("");
  const [color, setColor] = useState(PERSONA_COLORS[2]);
  const [voice, setVoice] = useState("autumn");

  useEffect(() => {
    if (!open) return;
    setName(existing?.name ?? "");
    setTitle(existing?.title ?? "");
    setEmoji(existing?.emoji ?? "✨");
    setPersonality(existing?.personality ?? "");
    setColor(existing?.color ?? PERSONA_COLORS[2]);
    setVoice(existing?.voice ?? "autumn");
  }, [open, existing]);

  const valid = name.trim().length >= 2 && personality.trim().length >= 15;

  const save = () => {
    if (!valid) return;
    const def = { id: existing?.id ?? "custom-" + uid(), name: name.trim(), title: title.trim(), emoji, personality: personality.trim(), color, voice };
    const next = existing ? list.map((p) => (p.id === existing.id ? def : p)) : [...list, def];
    // start chatting with the new persona right away
    setSettings({ customPersonas: next, personaId: def.id, aiVoice: { ...useHydra.getState().settings.aiVoice, [def.id]: voice } });
    useHydra.getState().setActive(null);
    onClose();
  };

  const remove = () => {
    if (!existing || !confirm(`Delete ${existing.name}?`)) return;
    const st = useHydra.getState().settings;
    setSettings({ customPersonas: list.filter((p) => p.id !== existing.id), forgotten: forget(st.forgotten, [existing.id]), ...(st.personaId === existing.id ? { personaId: "hydra" } : {}) });
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 sm:items-center sm:p-6"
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
            aria-label="Persona builder"
            onClick={(e) => e.stopPropagation()}
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 12, opacity: 0, transition: { duration: 0.14 } }}
            transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
            className="glass-strong relative max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl p-5 sm:rounded-3xl sm:p-7"
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 font-display text-xl font-semibold text-ink">
                  {existing ? "Edit persona" : "Create your persona"}
                </div>
                <div className="text-xs text-ink-faint">Give Hydra a new head with its own personality and voice</div>
              </div>
              <button onClick={onClose} className="rounded-xl p-2 text-ink-dim hover:bg-white/5" aria-label="Close">
                <X size={18} />
              </button>
            </div>

            {/* live preview card */}
            <motion.div layout className="mb-5 flex items-center gap-3 rounded-2xl border p-3" style={{ borderColor: color + "66", background: color + "14" }}>
              <motion.span key={emoji} initial={{ scale: 0.5, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} className="flex h-12 w-12 items-center justify-center rounded-2xl text-2xl" style={{ background: color + "30" }}>
                {emoji}
              </motion.span>
              <div className="min-w-0">
                <div className="truncate font-display text-lg font-semibold" style={{ color: inkOf(color) }}>
                  {name || "Your persona"}
                </div>
                <div className="truncate text-xs text-ink-dim">{title || "A short tagline"}</div>
              </div>
            </motion.div>

            {!existing && (
              <div className="mb-5">
                <div className="mb-2 text-xs font-semibold text-ink-faint">Start from a template</div>
                <div className="flex flex-wrap gap-1.5">
                  {PERSONA_TEMPLATES.map((t) => (
                    <button
                      key={t.name}
                      onClick={() => {
                        setName(t.name);
                        setTitle(t.title);
                        setEmoji(t.emoji);
                        setPersonality(t.personality);
                      }}
                      className="rounded-full border border-line px-3 py-1.5 text-xs text-ink-dim transition hover:border-ink-faint hover:text-ink"
                    >
                      {t.emoji} {t.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs text-ink-faint">Name</span>
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="e.g. Professor Bhaskar" className="w-full rounded-xl border border-line bg-white/[0.03] px-3 py-2.5 text-[16px] text-ink outline-none focus:border-glow/50 sm:text-sm" />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs text-ink-faint">Tagline</span>
                <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="e.g. Makes physics feel easy" className="w-full rounded-xl border border-line bg-white/[0.03] px-3 py-2.5 text-[16px] text-ink outline-none focus:border-glow/50 sm:text-sm" />
              </label>
            </div>

            <label className="mt-3 block">
              <span className="mb-1 flex items-center justify-between text-xs text-ink-faint">
                Personality & style <span>{personality.length}/700</span>
              </span>
              <textarea
                value={personality}
                onChange={(e) => setPersonality(e.target.value.slice(0, 700))}
                rows={4}
                placeholder="How should it talk? What does it care about? Any language (Hinglish?), catchphrases, rules…"
                className="w-full resize-none rounded-xl border border-line bg-white/[0.03] px-3 py-2.5 text-[16px] leading-relaxed text-ink outline-none focus:border-glow/50 sm:text-sm"
              />
            </label>

            <div className="mt-3">
              <div className="mb-1.5 text-xs text-ink-faint">Emoji</div>
              <div className="flex flex-wrap gap-1.5">
                {PERSONA_EMOJIS.map((e) => (
                  <button key={e} onClick={() => setEmoji(e)} aria-pressed={emoji === e} className={clsx("flex h-9 w-9 items-center justify-center rounded-xl text-lg transition", emoji === e ? "bg-white/15 ring-2 ring-glow" : "bg-white/[0.04] hover:bg-white/10")}>
                    {e}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 text-xs text-ink-faint">Colour</div>
                <div className="flex gap-1.5">
                  {PERSONA_COLORS.map((c) => (
                    <button key={c} onClick={() => setColor(c)} aria-label={`Colour ${c}`} aria-pressed={color === c} className={clsx("h-8 w-8 rounded-full transition", color === c && "ring-2 ring-white ring-offset-2 ring-offset-transparent")} style={{ background: c }} />
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1.5 text-xs text-ink-faint">Voice</div>
                <div className="flex gap-2">
                  <select value={voice} onChange={(e) => setVoice(e.target.value)} className="flex-1 rounded-xl border border-line bg-abyss-2 px-2 py-2 text-sm text-ink outline-none" aria-label="Voice">
                    {AI_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} · {v.vibe}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => {
                      const id = existing?.id ?? "preview-custom";
                      useHydra.getState().setSettings({ aiVoice: { ...useHydra.getState().settings.aiVoice, [id]: voice } });
                      void speak(`Hi, I'm ${name || "your new persona"}. ${title || "Ask me anything."}`, "persona-preview", id);
                    }}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-glow/15 text-glow hover:bg-glow/25"
                    aria-label="Preview voice"
                  >
                    <Play size={14} fill="currentColor" />
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-2">
              {existing && (
                <button onClick={remove} className="flex items-center gap-1.5 rounded-xl border border-danger/30 px-3 py-2.5 text-sm text-danger-soft hover:bg-danger/10">
                  <Trash2 size={15} /> Delete
                </button>
              )}
              <div className="flex-1" />
              <motion.button
                whileTap={{ scale: 0.97 }}
                onClick={save}
                disabled={!valid}
                className="flex items-center gap-2 rounded-xl bg-glow px-5 py-2.5 text-sm font-semibold text-abyss-0 disabled:opacity-40"
              >
                {existing ? "Save changes" : "Create & chat"}
              </motion.button>
            </div>
            {!valid && <div className="mt-2 text-right text-xs text-ink-faint">Add a name and a short personality (15+ characters)</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
