"use client";

import { memo, useEffect, useState } from "react";
import { AlertTriangle, ChevronDown } from "lucide-react";
import clsx from "clsx";
import Markdown from "./Markdown";
import { inkOf } from "@/lib/theme";
import { HEADS } from "@/lib/models";
import type { Council, CouncilHead } from "@/lib/store";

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
      ? "Starting…"
      : h.status === "thinking"
        ? "Thinking…"
        : h.status === "answering"
          ? "Answering…"
          : h.status === "done"
            ? `Finished ${h.rank === 1 ? "first" : h.rank === 2 ? "second" : "third"}`
            : "Didn't answer";

  return (
    <section aria-label={`${head.name}'s answer`} className="relative flex min-w-[82%] snap-center flex-col px-4 pb-3 pt-4 sm:min-w-0">
      {/* this head's progress, in its own colour */}
      <div className="absolute inset-x-0 top-0 h-[3px] bg-abyss-3">
        <div className="h-full origin-left transition-transform duration-300 ease-out" style={{ background: h.status === "error" ? "var(--danger)" : head.color, transform: `scaleX(${progress / 100})` }} />
      </div>
      <div className="flex items-baseline gap-2">
        <span className="font-display text-base font-semibold" style={{ color: inkOf(head.color) }}>
          {head.name}
        </span>
        <span className="ml-auto text-sm tabular-nums text-ink-faint">{(elapsed / 1000).toFixed(1)}s</span>
      </div>
      <div className={clsx("text-sm", running ? "shimmer" : "text-ink-faint")}>{label}</div>

      {h.status === "error" ? (
        <div className="mt-3 flex items-start gap-2 text-sm text-danger-soft">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {h.error}
        </div>
      ) : h.content ? (
        <div className="relative mt-2.5">
          <div className={clsx("overflow-hidden transition-all", open ? "max-h-none" : "max-h-40")}>
            <div className="[&_.prose-hydra]:text-[15px] [&_.prose-hydra]:leading-relaxed">
              <Markdown content={h.content} />
            </div>
          </div>
          {!open && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[var(--panel)] to-transparent" />}
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {[90, 75, 60].map((w, i) => (
            <div key={i} className="h-2.5 animate-pulse rounded-full bg-abyss-3" style={{ width: `${w}%` }} />
          ))}
        </div>
      )}

      <div className="mt-auto flex items-center gap-2 pt-2">
        {h.usage && (
          <span className="text-sm tabular-nums text-ink-faint">
            {h.usage.completion} tokens{tps ? ` · ${tps}/s` : ""}
          </span>
        )}
        {h.content && h.status !== "error" && (
          <button onClick={() => setOpen((v) => !v)} className="press hit ml-auto flex items-center gap-1 rounded-md text-sm text-ink-dim hover:text-ink">
            {open ? "Collapse" : "Read full"}
            <ChevronDown size={12} className={clsx("transition", open && "rotate-180")} />
          </button>
        )}
      </div>
    </section>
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
        : `${done} of ${ids.length} heads answered. The verdict is below.`;

  return (
    <div className="mb-5">
      <p className="mb-2.5 text-sm text-ink-dim" aria-live="polite">
        <span className="font-semibold text-ink">Council of Heads.</span> {council.auto && "Hydra called it for this question. "}
        <span className={clsx(council.phase !== "done" && "shimmer")}>{phaseText}</span>
      </p>
      <div className="-mx-4 overflow-hidden border-y border-line bg-[var(--panel)] sm:mx-0 sm:rounded-2xl sm:border-x">
        <div className="flex snap-x snap-mandatory divide-x divide-line overflow-x-auto sm:grid sm:grid-cols-3">
          {ids.map((id) => (
            <HeadCard key={id} id={id} h={council.heads[id]} live={live} />
          ))}
        </div>
      </div>
    </div>
  );
}

export default memo(CouncilPanel);
