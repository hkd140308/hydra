"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, AudioLines, Globe, Loader2, Mic, Square } from "lucide-react";
import clsx from "clsx";
import { useRecorder } from "@/lib/voice";
import { useLive } from "@/lib/live";
import { getPersona, LANGUAGES } from "@/lib/personas";
import { councilSetting, useHydra, type CouncilSetting } from "@/lib/store";
import { sfx } from "@/lib/sfx";
import { HeadDots } from "./HydraMark";

const chip = (on: boolean) =>
  clsx("press hit flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-sm max-[359px]:px-1.5 hover:bg-abyss-3/60", on ? "text-ink" : "text-ink-faint");

interface Props {
  onSend: (text: string, viaVoice: boolean) => void;
  onStop: () => void;
  onCall?: () => void;
  busy: boolean;
  personaId: string;
}

/** Kept while the box moves between the home screen and a chat, so a half-typed question is never lost. */
let draft = "";

export default function Composer({ onSend, onStop, onCall, busy, personaId }: Props) {
  const [text, setDraft] = useState(draft);
  const setText = (t: string) => {
    draft = t;
    setDraft(t);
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
    onSend(t, false);
    setText("");
  };

  const langLabel = LANGUAGES.find((l) => l.id === lang)?.label ?? "English";

  return (
    <div className="mx-auto w-full max-w-[43rem]">
      <AnimatePresence>
        {(rec.recording || rec.busy || rec.error) && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className={clsx(
              "mb-2 flex items-center justify-center gap-2 text-sm",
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

      <div data-tour="composer" className="rounded-3xl border border-line bg-[var(--panel)] p-2 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_6px_20px_-10px_rgb(0_0_0/0.18)] transition-colors focus-within:border-ink-faint">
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
          enterKeyHint="send"
          placeholder={council ? "Ask all three heads…" : `Ask ${persona.name}…`}
          aria-label="Message Hydra"
          className="block max-h-[200px] min-h-11 w-full resize-none bg-transparent px-2.5 pb-1 pt-2.5 text-[17px] leading-6 text-ink placeholder:text-ink-faint focus:outline-none"
        />
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              sfx("click");
              setSettings({ web: !web });
            }}
            aria-pressed={web}
            aria-label={`Web search: ${web ? "Auto" : "Off"}`}
            data-tour="web"
            title={web ? "Web: Auto. Hydra searches the web by itself whenever a question needs current info. Tap to turn web search off." : "Web search is off. Tap to let Hydra search automatically again."}
            className={chip(web)}
          >
            <Globe size={15} />
            <span className="max-[359px]:hidden">
              Web<span className={web ? "max-sm:hidden" : ""}>: {web ? "Auto" : "Off"}</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              sfx("click");
              setSettings({ council: NEXT[councilMode] });
            }}
            aria-pressed={councilMode !== "off"}
            aria-label={`Council: ${councilMode === "auto" ? "Auto" : councilMode === "on" ? "All 3" : "Off"}`}
            data-tour="council"
            title={
              councilMode === "auto"
                ? "Council: Auto. Hydra calls all three heads by itself for comparisons, decisions, fact checks and tricky questions. Tap to ask all three heads every time."
                : councilMode === "on"
                  ? "Council: All 3. Every question goes to all three heads and a judge. Tap to turn off."
                  : "Council: Off. One head answers, and you can still tap \"Ask all three heads\" under any new answer. Tap for Auto."
            }
            className={chip(councilMode !== "off")}
          >
            <HeadDots state={councilMode} />
            <span>
              <span className="max-sm:hidden">Council: </span>
              {councilMode === "auto" ? "Auto" : councilMode === "on" ? "All 3" : "Off"}
            </span>
          </button>

          <span className="flex-1" />

          {onCall && (
            <button
              type="button"
              onClick={onCall}
              disabled={busy || rec.recording}
              data-tour="call"
              aria-label="Start a live voice call with Hydra"
              title="Live voice call: talk to Hydra hands-free"
              className="press flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full text-[15px] text-ink-dim hover:bg-abyss-3/60 hover:text-ink disabled:opacity-40 sm:px-3"
            >
              <AudioLines size={19} />
              <span className="hidden sm:inline">Call</span>
            </button>
          )}

          <button
            type="button"
            onClick={rec.recording ? rec.stop : rec.start}
            disabled={rec.busy || busy}
            aria-label={rec.recording ? "Stop recording and send" : "Speak your question"}
            className={clsx(
              "press relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40",
              rec.recording ? "bg-glow-2 text-abyss-0" : "text-ink-dim hover:bg-abyss-3/60 hover:text-ink",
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
              className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink text-abyss-0"
            >
              <Square size={15} fill="currentColor" />
            </button>
          ) : (
            <button
              type="button"
              onClick={submit}
              disabled={!text.trim()}
              aria-label="Send"
              className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-glow text-abyss-0 hover:bg-glow-soft disabled:bg-abyss-3 disabled:text-ink-faint"
            >
              <ArrowUp size={20} strokeWidth={2.5} />
            </button>
          )}
        </div>
      </div>
      <p className="mt-2 hidden text-center text-sm text-ink-faint sm:block">Hydra can make mistakes. Check anything important.</p>
    </div>
  );
}
