"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, AudioLines, Globe, Loader2, Mic, Square, Swords } from "lucide-react";
import clsx from "clsx";
import { useRecorder } from "@/lib/voice";
import { useLive } from "@/lib/live";
import { getPersona, LANGUAGES } from "@/lib/personas";
import { councilSetting, useHydra, type CouncilSetting } from "@/lib/store";
import { sfx } from "@/lib/sfx";
import HudCorners from "./fx/HudCorners";

interface Props {
  onSend: (text: string, viaVoice: boolean) => void;
  onStop: () => void;
  onCall?: () => void;
  busy: boolean;
  personaId: string;
}

export default function Composer({ onSend, onStop, onCall, busy, personaId }: Props) {
  const [text, setText] = useState("");
  const [waves, setWaves] = useState<number[]>([]);
  const shock = () => {
    const id = Date.now();
    setWaves((w) => [...w, id]);
    setTimeout(() => setWaves((w) => w.filter((x) => x !== id)), 900);
  };
  const ta = useRef<HTMLTextAreaElement>(null);
  const level = useLive((s) => s.level);
  const lang = useHydra((s) => s.settings.lang);
  const web = useHydra((s) => s.settings.web !== false);
  const councilMode = useHydra((s) => councilSetting(s.settings.council));
  const council = councilMode === "on";
  const NEXT: Record<CouncilSetting, CouncilSetting> = { auto: "on", on: "off", off: "auto" };
  const setSettings = useHydra((s) => s.setSettings);
  const persona = getPersona(personaId);
  const rec = useRecorder((t) => {
    shock();
    onSend(t, true);
  });

  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = Math.min(200, el.scrollHeight) + "px";
  }, [text]);

  // "/" focuses the box from anywhere
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "TEXTAREA" && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        ta.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const submit = () => {
    const t = text.trim();
    if (!t || busy) return;
    shock();
    onSend(t, false);
    setText("");
  };

  const langLabel = LANGUAGES.find((l) => l.id === lang)?.label ?? "English";

  return (
    <div className="mx-auto w-full max-w-3xl">
      <AnimatePresence>
        {(rec.recording || rec.busy || rec.error) && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className={clsx(
              "mb-2 flex items-center justify-center gap-2 text-xs",
              rec.error ? "text-danger" : "text-violet-soft",
            )}
          >
            {rec.recording && (
              <>
                <span className="flex h-4 items-end gap-[3px]">
                  {Array.from({ length: 12 }).map((_, i) => (
                    <span
                      key={i}
                      className="w-[3px] rounded-full bg-glow-2"
                      style={{ height: `${20 + Math.abs(Math.sin(i * 1.7 + level * 9)) * level * 80}%`, transition: "height 80ms" }}
                    />
                  ))}
                </span>
                Listening in {langLabel}… tap the mic to send
              </>
            )}
            {rec.busy && (
              <>
                <Loader2 size={13} className="animate-spin" /> Turning your voice into words…
              </>
            )}
            {rec.error && !rec.recording && !rec.busy && rec.error}
          </motion.div>
        )}
      </AnimatePresence>

      <div data-tour="composer" className="glow-border glass rounded-[28px] p-2 pl-4 transition">
        <HudCorners size={16} inset={-3} pulse />
        {/* send shockwave */}
        <AnimatePresence>
          {waves.map((id) => (
            <motion.span
              key={id}
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-[28px] border-2 border-glow"
              initial={{ opacity: 0.9, scale: 1 }}
              animate={{ opacity: 0, scale: 1.08 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.8, ease: "easeOut" }}
              style={{ boxShadow: "0 0 40px rgb(var(--glow-rgb)/0.6)" }}
            />
          ))}
        </AnimatePresence>
        <div className="flex items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => {
              sfx("click");
              setSettings({ web: !web });
            }}
            aria-pressed={web}
            data-tour="web"
            title={web ? "Web: Auto. Hydra searches the web by itself whenever a question needs current info. Tap to turn web search off." : "Web search is off. Tap to let Hydra search automatically again."}
            className={clsx(
              "hit flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition",
              web ? "border-glow-3/50 bg-glow-3/15 text-blue-soft shadow-[0_0_14px_-4px_var(--glow-3)]" : "border-line text-ink-faint hover:text-ink",
            )}
          >
            <Globe size={12} /> Web: {web ? "Auto" : "Off"}
          </button>
          <button
            type="button"
            onClick={() => {
              sfx("click");
              setSettings({ council: NEXT[councilMode] });
            }}
            aria-pressed={councilMode !== "off"}
            data-tour="council"
            title={
              councilMode === "auto"
                ? "Council: Auto. Hydra calls all three heads by itself for comparisons, decisions, fact checks and tricky questions. Tap to ask all three heads every time."
                : councilMode === "on"
                  ? "Council: All 3. Every question goes to all three heads and a judge. Tap to turn off."
                  : "Council: Off. One head answers, and you can still tap \"Ask all three heads\" under any new answer. Tap for Auto."
            }
            className={clsx(
              "hit flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition",
              councilMode === "on"
                ? "border-glow-2/60 bg-glow-2/20 text-violet-soft shadow-[0_0_14px_-4px_var(--glow-2)]"
                : councilMode === "auto"
                  ? "border-glow-2/40 bg-glow-2/10 text-violet-soft"
                  : "border-line text-ink-faint hover:text-ink",
            )}
          >
            <Swords size={12} /> Council: {councilMode === "auto" ? "Auto" : councilMode === "on" ? "All 3" : "Off"}
          </button>
          <span className="hidden text-[11px] text-ink-faint sm:inline">
            {councilMode === "on" ? "3 heads answer · a judge merges" : councilMode === "auto" ? "Hydra decides when to search & debate" : ""}
          </span>
        </div>
        <div className="flex items-end gap-2">
          <textarea
            ref={ta}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            rows={1}
            placeholder={council ? "Ask the Council…" : `Ask ${persona.name}…`}
            aria-label="Message Hydra"
            className="max-h-[200px] min-h-[44px] flex-1 resize-none bg-transparent py-3 text-[16px] leading-6 text-ink placeholder:whitespace-nowrap placeholder:text-ink-faint focus:outline-none sm:text-[15px]"
          />

          {onCall && (
            <motion.button
              type="button"
              onClick={onCall}
              disabled={busy || rec.recording}
              whileTap={{ scale: 0.9 }}
              data-tour="call"
              aria-label="Start a live voice call with Hydra"
              title="Live voice call: talk to Hydra hands-free"
              className="group relative flex h-11 shrink-0 items-center gap-1.5 overflow-hidden rounded-full border border-glow-2/50 bg-gradient-to-br from-glow-2/25 to-glow/15 px-3 text-violet-soft shadow-[0_0_22px_-6px_var(--glow-2)] transition disabled:opacity-40"
            >
              <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition duration-700 group-hover:translate-x-full" />
              <AudioLines size={18} className="relative" />
              <span className="relative hidden text-[12.5px] font-semibold sm:inline">Call</span>
            </motion.button>
          )}

          <button
            type="button"
            onClick={rec.recording ? rec.stop : rec.start}
            disabled={rec.busy || busy}
            aria-label={rec.recording ? "Stop recording and send" : "Speak your question"}
            className={clsx(
              "relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition disabled:opacity-40",
              rec.recording ? "bg-glow-2 text-abyss-0" : "text-ink-dim hover:bg-white/5 hover:text-ink",
            )}
          >
            {rec.recording && (
              <span
                className="absolute inset-0 rounded-full bg-glow-2/40"
                style={{ transform: `scale(${1 + level * 0.8})`, transition: "transform 80ms" }}
              />
            )}
            <Mic size={19} className="relative" />
          </button>

          {busy ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop generating"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-glow/40 bg-glow/10 text-glow transition hover:bg-glow/20"
            >
              <Square size={15} fill="currentColor" />
            </button>
          ) : (
            <motion.button
              type="button"
              onClick={submit}
              disabled={!text.trim()}
              whileTap={{ scale: 0.9 }}
              aria-label="Send"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-glow to-[var(--sky)] text-abyss-0 shadow-[0_0_25px_rgb(var(--glow-rgb)/0.55)] transition disabled:from-white/10 disabled:to-white/5 disabled:text-ink-faint disabled:shadow-none"
            >
              <ArrowUp size={20} strokeWidth={2.5} />
            </motion.button>
          )}
        </div>
      </div>
      <div className="mt-2 hidden text-center text-[11px] text-ink-faint sm:block">
        Enter to send · Shift + Enter for a new line · <kbd className="font-mono">/</kbd> to focus · Hydra can make mistakes
      </div>
    </div>
  );
}
