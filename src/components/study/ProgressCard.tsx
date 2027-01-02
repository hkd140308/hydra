"use client";

import { dayKey } from "@/lib/store";
import { useState } from "react";
import { motion } from "framer-motion";
import clsx from "clsx";
import { Flame } from "lucide-react";
import { BADGES, levelOf, streak, useProgress } from "@/lib/progress";
import { useCountUp } from "../fx/fx";

/** Streak flame, level/XP bar, this week's activity and badges. */
export default function ProgressCard() {
  const p = useProgress();
  const [showAll, setShowAll] = useState(false);
  const s = streak(p.days);
  const lv = levelOf(p.xp);
  const xp = Math.round(useCountUp(p.xp));
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const k = dayKey(d);
    return { k, on: p.days.includes(k), label: d.toLocaleDateString("en", { weekday: "narrow" }) };
  });
  const earned = BADGES.filter((b) => p.badges[b.id]);

  return (
    <div className="glass relative mt-6 overflow-hidden rounded-3xl p-4 sm:p-5" data-tour="progress">
      <div className="flex flex-wrap items-center gap-4">
        {/* streak flame */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center">
            <Flame size={30} strokeWidth={1.75} className={s ? "text-ember" : "text-ink-faint"} fill={s ? "currentColor" : "none"} fillOpacity={0.25} />
          </div>
          <div>
            <div className="font-display text-2xl font-bold leading-none text-ink">{s}</div>
            <div className="text-xs text-ink-faint">day streak</div>
          </div>
        </div>

        {/* level */}
        <div className="min-w-[180px] flex-1">
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-display font-semibold text-ink">
              Lv {lv.level} · {lv.rank}
            </span>
            <span className="tabular-nums text-ink-dim">
              {xp} / {lv.to} XP
            </span>
          </div>
          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/5">
            <motion.div className="h-full rounded-full bg-glow" initial={false} animate={{ width: `${Math.max(3, lv.pct * 100)}%` }} transition={{ type: "spring", stiffness: 60, damping: 16 }} />
          </div>
          <div className="mt-2 flex gap-1.5">
            {week.map((d) => (
              <div key={d.k} className="flex flex-1 flex-col items-center gap-1">
                <span className={clsx("h-2 w-full rounded-full", d.on ? "bg-ember " : "bg-abyss-3")} />
                <span className="text-xs text-ink-faint">{d.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* badges */}
      <div className="mt-4 border-t border-line pt-3">
        <div className="mb-2 flex items-center justify-between text-xs font-semibold text-ink-faint">
          Badges: {earned.length} of {BADGES.length}
          <button onClick={() => setShowAll((v) => !v)} className="normal-case tracking-normal text-ink-dim hover:text-glow">
            {showAll ? "Show less" : "See all"}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {(showAll ? BADGES : BADGES.slice(0, 6)).map((b) => {
            const has = !!p.badges[b.id];
            return (
              <motion.div
                key={b.id}
                title={`${b.name}: ${b.desc}`}
                className={clsx("flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs", has ? "border-gold/50 bg-gold/10 text-gold-soft " : "border-line text-ink-faint")}
              >
                <span className={clsx(!has && "opacity-40 grayscale")}>{b.icon}</span>
                {b.name}
                {!has && showAll && <span className="hidden text-xs text-ink-faint sm:inline">· {b.desc}</span>}
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
