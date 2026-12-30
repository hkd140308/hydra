"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, Play, Square, X } from "lucide-react";
import clsx from "clsx";
import { jsRunnerDocument, runPython } from "@/lib/code";

interface Line {
  kind: "out" | "err" | "status";
  text: string;
}

export const RUNNABLE = new Set(["python", "py", "javascript", "js", "mjs"]);

/** Inline ▶ Run button + output console for Python (Pyodide) and JavaScript (sandboxed frame). */
export function useRunner(lang: string, code: string) {
  const [lines, setLines] = useState<Line[]>([]);
  const [running, setRunning] = useState(false);
  const [open, setOpen] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);
  const [jsDoc, setJsDoc] = useState<string | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const isPy = lang === "python" || lang === "py";

  useEffect(() => {
    if (!jsDoc) return;
    const timeout = setTimeout(() => finishJs("Stopped after 10s."), 10_000);
    const on = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || !e.data?.__hydra) return;
      if (e.data.level === "done") return finishJs();
      setLines((l) => [...l, { kind: e.data.level === "error" ? "err" : "out", text: e.data.text }]);
    };
    const finishJs = (msg?: string) => {
      clearTimeout(timeout);
      if (msg) setLines((l) => [...l, { kind: "err", text: msg }]);
      setRunning(false);
      setJsDoc(null);
    };
    window.addEventListener("message", on);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener("message", on);
    };
  }, [jsDoc]);

  const run = () => {
    setOpen(true);
    setLines([]);
    setRunning(true);
    if (isPy) {
      stopRef.current = runPython(code, (type, text) => {
        if (type === "done") {
          setRunning(false);
          setLines((l) => l.filter((x) => x.kind !== "status"));
        } else if (type === "status") setLines((l) => [...l.filter((x) => x.kind !== "status"), { kind: "status", text }]);
        else setLines((l) => [...l.filter((x) => x.kind !== "status"), { kind: type, text }]);
      });
    } else {
      setJsDoc(jsRunnerDocument(code));
    }
  };
  const stop = () => {
    stopRef.current?.();
    setJsDoc(null);
    setRunning(false);
  };

  const panel = (
    <>
      {jsDoc && (
        <iframe ref={frame} srcDoc={jsDoc} sandbox="allow-scripts" className="hidden" title="JavaScript runner" />
      )}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t border-line"
          >
            <div className="flex items-center justify-between bg-white/[0.03] px-4 py-1.5">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-ink-faint">
                Output · {isPy ? "Python (in your browser)" : "JavaScript (sandboxed)"}
              </span>
              <button onClick={() => setOpen(false)} className="rounded p-1 text-ink-faint hover:text-ink" aria-label="Close output">
                <X size={13} />
              </button>
            </div>
            <div className="max-h-64 overflow-auto px-4 py-3 font-mono text-[12.5px] leading-relaxed">
              {lines.length === 0 && !running && <div className="text-ink-faint">(no output)</div>}
              {lines.map((l, i) => (
                <div
                  key={i}
                  className={clsx(
                    "whitespace-pre-wrap",
                    l.kind === "err" ? "text-danger-soft" : l.kind === "status" ? "shimmer" : "text-green-soft",
                  )}
                >
                  {l.text}
                </div>
              ))}
              {running && lines.every((l) => l.kind !== "status") && <span className="caret" />}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );

  const button = (
    <button
      type="button"
      onClick={running ? stop : run}
      className={clsx(
        "flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition",
        running ? "bg-danger/20 text-danger-soft" : "bg-glow/15 text-glow hover:bg-glow/25",
      )}
      aria-label={running ? "Stop" : "Run code"}
    >
      {running ? (
        <>
          <Loader2 size={12} className="animate-spin" /> <Square size={10} fill="currentColor" /> Stop
        </>
      ) : (
        <>
          <Play size={12} fill="currentColor" /> Run
        </>
      )}
    </button>
  );

  return { button, panel };
}
