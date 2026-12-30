"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Code2, Copy, Download, ExternalLink, Eye, Monitor, RotateCw, Smartphone, Tablet, Terminal, X } from "lucide-react";
import clsx from "clsx";
import { openInNewTab, usePreview } from "@/lib/code";
import HudCorners from "./fx/HudCorners";

const DEVICES = [
  { id: "desktop", icon: Monitor, w: "100%", label: "Laptop" },
  { id: "tablet", icon: Tablet, w: "768px", label: "Tablet" },
  { id: "phone", icon: Smartphone, w: "390px", label: "Phone" },
] as const;

export default function PreviewPanel() {
  const { open, doc, title, version, console: lines, close, reload, log } = usePreview();
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const [device, setDevice] = useState<(typeof DEVICES)[number]["id"]>("desktop");
  const [showConsole, setShowConsole] = useState(false);
  const [copied, setCopied] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  // console messages from inside the sandbox
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || !e.data?.__hydra) return;
      log({ level: e.data.level, text: String(e.data.text).slice(0, 2000) });
      if (e.data.level === "error") setShowConsole(true);
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, [log]);

  useEffect(() => {
    if (!open) return;
    setTab("preview");
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, close, version]);

  const errors = lines.filter((l) => l.level === "error").length;
  const dev = DEVICES.find((d) => d.id === device)!;

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          className="night-scope fixed inset-0 z-[65] flex flex-col border border-line bg-abyss-1/[0.97] backdrop-blur-xl lg:inset-y-3 lg:left-auto lg:right-3 lg:w-[min(780px,52vw)] lg:rounded-[28px] lg:shadow-[0_30px_100px_-20px_rgba(0,0,0,0.9)]"
          initial={{ x: "105%", opacity: 0.6 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: "105%", opacity: 0.6 }}
          transition={{ type: "spring", stiffness: 260, damping: 30 }}
          aria-label="Live preview"
        >
          <span className="hidden lg:block">
            <HudCorners size={18} inset={-2} pulse />
          </span>
          {/* header */}
          <div className="flex items-center gap-2 border-b border-line px-3 py-2.5 pt-[max(10px,env(safe-area-inset-top))] sm:px-4">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#4ade80] opacity-60" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#4ade80]" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-ink-faint">Live preview · sandboxed</div>
              <div className="truncate font-display text-sm font-semibold text-ink">{title}</div>
            </div>
            <div className="flex rounded-xl border border-line bg-white/[0.03] p-0.5" role="tablist">
              {(
                [
                  ["preview", Eye, "Preview"],
                  ["code", Code2, "Code"],
                ] as const
              ).map(([id, Icon, label]) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={clsx("flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs transition", tab === id ? "bg-glow text-abyss-0" : "text-ink-dim hover:text-ink")}
                >
                  <Icon size={13} /> <span className="hidden sm:inline">{label}</span>
                </button>
              ))}
            </div>
            <button onClick={close} className="rounded-xl p-2 text-ink-dim hover:bg-white/5 hover:text-ink" aria-label="Close preview">
              <X size={18} />
            </button>
          </div>

          {/* toolbar */}
          <div className="flex items-center gap-1 border-b border-line px-3 py-1.5 sm:px-4">
            {tab === "preview" &&
              DEVICES.map((d) => (
                <button
                  key={d.id}
                  onClick={() => setDevice(d.id)}
                  aria-pressed={device === d.id}
                  title={d.label}
                  className={clsx("rounded-lg p-1.5 transition", device === d.id ? "bg-glow/15 text-glow" : "text-ink-faint hover:text-ink")}
                  aria-label={`${d.label} size`}
                >
                  <d.icon size={15} />
                </button>
              ))}
            <div className="flex-1" />
            <button onClick={reload} className="rounded-lg p-1.5 text-ink-dim hover:text-glow" aria-label="Reload" title="Reload">
              <RotateCw size={15} />
            </button>
            <button
              onClick={() => {
                void navigator.clipboard.writeText(doc);
                setCopied(true);
                setTimeout(() => setCopied(false), 1400);
              }}
              className="rounded-lg p-1.5 text-ink-dim hover:text-glow"
              aria-label="Copy code"
              title="Copy code"
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
            </button>
            <button
              onClick={() => {
                const a = document.createElement("a");
                a.href = URL.createObjectURL(new Blob([doc], { type: "text/html" }));
                a.download = `${title.replace(/[^\w]+/g, "-").toLowerCase() || "hydra-preview"}.html`;
                a.click();
                URL.revokeObjectURL(a.href);
              }}
              className="rounded-lg p-1.5 text-ink-dim hover:text-glow"
              aria-label="Download HTML"
              title="Download .html"
            >
              <Download size={15} />
            </button>
            <button onClick={() => openInNewTab(doc, title)} className="rounded-lg p-1.5 text-ink-dim hover:text-glow" aria-label="Open in new tab" title="Open in new tab">
              <ExternalLink size={15} />
            </button>
            <button
              onClick={() => setShowConsole((v) => !v)}
              aria-pressed={showConsole}
              className={clsx("relative flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs transition", showConsole ? "bg-white/10 text-ink" : "text-ink-dim hover:text-ink")}
            >
              <Terminal size={14} /> Console
              {lines.length > 0 && (
                <span className={clsx("rounded-full px-1.5 text-[10px] font-bold", errors ? "bg-danger text-abyss-0" : "bg-white/15")}>{lines.length}</span>
              )}
            </button>
          </div>

          {/* body */}
          <div className="relative min-h-0 flex-1 overflow-hidden">
            {tab === "preview" ? (
              <div className="flex h-full items-start justify-center overflow-auto bg-[#0b0f17] p-0 sm:p-3">
                <motion.div
                  key={device}
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className={clsx("h-full overflow-hidden bg-[#fff] shadow-2xl", device !== "desktop" && "sm:rounded-[22px] sm:border-[6px] sm:border-[#1d2433]")}
                  style={{ width: dev.w, maxWidth: "100%" }}
                >
                  <iframe
                    ref={frame}
                    key={version}
                    title={title}
                    srcDoc={doc}
                    // No allow-same-origin: the generated code can't read Hydra's storage, cookies or login.
                    sandbox="allow-scripts allow-modals allow-forms allow-pointer-lock allow-popups"
                    className="h-full w-full border-0 bg-[#fff]"
                  />
                </motion.div>
              </div>
            ) : (
              <pre className="h-full overflow-auto bg-[#020812] p-4 font-mono text-[12.5px] leading-relaxed text-[#cfe4ff]">{doc.replace(/<script>\n\(function\(\)\{[\s\S]*?<\/script>/, "")}</pre>
            )}

            <AnimatePresence>
              {showConsole && (
                <motion.div
                  initial={{ y: "100%" }}
                  animate={{ y: 0 }}
                  exit={{ y: "100%" }}
                  transition={{ type: "spring", stiffness: 300, damping: 32 }}
                  className="absolute inset-x-0 bottom-0 max-h-[42%] overflow-y-auto border-t border-line bg-[#050a14]/95 p-3 font-mono text-[12px] backdrop-blur"
                >
                  {lines.length === 0 ? (
                    <div className="text-ink-faint">No console output yet.</div>
                  ) : (
                    lines.map((l, i) => (
                      <div key={i} className={clsx("whitespace-pre-wrap border-b border-white/5 py-1", l.level === "error" ? "text-[#fda4af]" : l.level === "warn" ? "text-[#fde68a]" : "text-[#cfe4ff]")}>
                        <span className="mr-2 text-ink-faint">{l.level === "error" ? "✖" : l.level === "warn" ? "⚠" : "›"}</span>
                        {l.text}
                      </div>
                    ))
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
