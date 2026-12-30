"use client";

import { memo, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, ChevronDown, Hourglass, Scale } from "lucide-react";
import clsx from "clsx";
import Markdown from "./Markdown";
import { inkOf } from "@/lib/theme";
import { HEADS } from "@/lib/models";
import type { Council, CouncilHead } from "@/lib/store";

const PLACE: Record<number, { label: string; color: string }> = {
  1: { label: "1st", color: "#facc15" },
  2: { label: "2nd", color: "#cbd5e1" },
  3: { label: "3rd", color: "#f59e0b" },
};

function useTicker(active: boolean) {
  const [, set] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => set((n) => n + 1), 100);
    return () => clearInterval(id);
  }, [active]);
}

function HeadCard({ id, h, live }: { id: string; h: CouncilHead; live: boolean }) {
  const head = HEADS.find((x) => x.id === id)!;
  const [open, setOpen] = useState(false);
  const running = live && (h.status === "waiting" || h.status === "thinking" || h.status === "answering");
  useTicker(running);
  const elapsed = h.ms ?? (running ? Date.now() - h.startedAt : 0);
  const tps = h.usage?.completionTime ? Math.round(h.usage.completion / h.usage.completionTime) : null;
  // progress: grows with text, completes when done
  const progress = h.status === "done" ? 100 : h.status === "error" ? 100 : Math.min(92, 8 + h.content.length / 12);

  const label =
    h.status === "waiting"
      ? "Waking…"
      : h.status === "thinking"
        ? "Thinking…"
        : h.status === "answering"
          ? "Answering…"
          : h.status === "done"
            ? `Finished ${h.rank === 1 ? "first" : h.rank === 2 ? "second" : "third"}`
            : "Resting";

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className={clsx(
        "glass relative flex min-w-[82%] snap-center flex-col overflow-hidden rounded-3xl p-3.5 sm:min-w-0",
        h.status === "done" && h.rank === 1 && "ring-1",
      )}
      style={{ ["--tw-ring-color" as string]: head.color + "88", boxShadow: h.status === "done" && h.rank === 1 ? `0 0 40px -12px ${head.color}` : undefined }}
    >
      <div className="absolute inset-x-0 top-0 h-[3px]" style={{ background: `linear-gradient(90deg, transparent, ${head.color}, transparent)` }} />
      <div className="flex items-center gap-2">
        <span
          className={clsx("h-2.5 w-2.5 shrink-0 rounded-full", running && "animate-pulse")}
          style={{ background: head.color, boxShadow: `0 0 10px ${head.color}` }}
        />
        <span className="font-display text-sm font-semibold" style={{ color: inkOf(head.color) }}>
          {head.name}
        </span>
        <span className="ml-auto font-mono text-[11px] text-ink-faint">{(elapsed / 1000).toFixed(1)}s</span>
        {h.rank && PLACE[h.rank] && (
          <span
            className="rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#04202c]"
            style={{ background: PLACE[h.rank].color, boxShadow: `0 0 10px ${PLACE[h.rank].color}88` }}
          >
            {PLACE[h.rank].label}
          </span>
        )}
      </div>
      <div className={clsx("mt-0.5 text-[11px]", running ? "shimmer" : "text-ink-faint")}>{label}</div>

      <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/5">
        <motion.div
          className="h-full rounded-full"
          style={{ background: h.status === "error" ? "#fb7185" : head.color, boxShadow: `0 0 8px ${head.color}` }}
          initial={false}
          animate={{ width: `${progress}%` }}
          transition={{ type: "spring", stiffness: 70, damping: 18 }}
        />
      </div>

      {h.status === "error" ? (
        <div className="mt-3 flex items-start gap-2 text-xs text-danger-soft">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {h.error}
        </div>
      ) : h.content ? (
        <div className="relative mt-3 text-[13px]">
          <div className={clsx("overflow-hidden transition-all", open ? "max-h-none" : "max-h-40")}>
            <div className="[&_.prose-hydra]:text-[13px] [&_.prose-hydra]:leading-relaxed">
              <Markdown content={h.content} />
            </div>
          </div>
          {!open && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[var(--panel)] to-transparent" />}
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {[90, 75, 60].map((w, i) => (
            <div key={i} className="h-2.5 animate-pulse rounded-full bg-white/5" style={{ width: `${w}%` }} />
          ))}
        </div>
      )}

      <div className="mt-auto flex items-center gap-2 pt-2">
        {h.usage && (
          <span className="font-mono text-[10.5px] text-ink-faint">
            ↓{h.usage.completion}
            {tps ? ` · ⚡${tps} t/s` : ""}
          </span>
        )}
        {h.content && h.status !== "error" && (
          <button onClick={() => setOpen((v) => !v)} className="hit ml-auto flex items-center gap-1 text-[11px] text-ink-dim hover:text-glow">
            {open ? "Collapse" : "Read full"}
            <ChevronDown size={12} className={clsx("transition", open && "rotate-180")} />
          </button>
        )}
      </div>
    </motion.div>
  );
}

function CouncilPanel({ council, live }: { council: Council; live: boolean }) {
  const ids = HEADS.map((h) => h.id).filter((id) => council.heads[id]);
  const done = ids.filter((id) => council.heads[id].status === "done").length;
  const phaseText =
    council.phase === "debating"
      ? `${ids.length} heads are answering… (${done}/${ids.length} done)`
      : council.phase === "judging"
        ? "The judge is weighing the answers…"
        : `${done} of ${ids.length} heads answered · verdict below`;

  return (
    <div className="mb-3">
      <div className="mb-2 flex items-center gap-2 text-xs">
        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-glow-2/20 text-violet-soft">
          {council.phase === "done" ? <Scale size={13} /> : <Hourglass size={13} className="animate-pulse" />}
        </span>
        <span className="font-display font-semibold tracking-wide text-violet-soft">Council of Heads</span>
        {council.auto && (
          <span className="rounded-full border border-glow-2/40 bg-glow-2/10 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.14em] text-violet-soft">
            auto-convened
          </span>
        )}
        <span className={clsx("text-ink-faint", council.phase !== "done" && "shimmer")}>{phaseText}</span>
      </div>
      <div className="-mx-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
        {ids.map((id) => (
          <HeadCard key={id} id={id} h={council.heads[id]} live={live} />
        ))}
      </div>
    </div>
  );
}

export default memo(CouncilPanel);
