"use client";

import { dayKey } from "@/lib/store";
import { useState } from "react";
import { motion } from "framer-motion";
import clsx from "clsx";
import { BADGES, levelOf, streak, useProgress } from "@/lib/progress";
import { useCountUp } from "../fx/fx";
import HudCorners from "../fx/HudCorners";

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
    <div className="glass relative mt-6 overflow-hidden rounded-[28px] p-4 sm:p-5" data-tour="progress">
      <HudCorners size={14} inset={-2} color="rgb(var(--glow-2-rgb)/0.7)" />
      <div className="flex flex-wrap items-center gap-4">
        {/* streak flame */}
        <div className="flex items-center gap-3">
          <div className="relative flex h-14 w-14 items-center justify-center">
            {s > 0 && <motion.span className="absolute inset-0 rounded-full bg-[#fb923c]/30 blur-xl" animate={{ scale: [1, 1.25, 1], opacity: [0.6, 1, 0.6] }} transition={{ duration: 1.6, repeat: Infinity }} />}
            <motion.span className={clsx("relative text-4xl", !s && "opacity-30 grayscale")} animate={s ? { rotate: [-4, 4, -4], scale: [1, 1.08, 1] } : {}} transition={{ duration: 1.2, repeat: Infinity }}>
              🔥
            </motion.span>
          </div>
          <div>
            <div className="font-display text-2xl font-bold leading-none text-ink">{s}</div>
            <div className="text-[11px] uppercase tracking-[0.16em] text-ink-faint">day streak</div>
          </div>
        </div>

        {/* level */}
        <div className="min-w-[180px] flex-1">
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-display font-semibold text-ink">
              Lv {lv.level} · <span className="text-glow">{lv.rank}</span>
            </span>
            <span className="font-mono text-ink-dim">
              {xp} / {lv.to} XP
            </span>
          </div>
          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/5">
            <motion.div className="h-full rounded-full bg-gradient-to-r from-glow via-glow-2 to-glow" initial={false} animate={{ width: `${Math.max(3, lv.pct * 100)}%` }} transition={{ type: "spring", stiffness: 60, damping: 16 }} style={{ boxShadow: "0 0 12px var(--glow)" }} />
          </div>
          <div className="mt-2 flex gap-1.5">
            {week.map((d) => (
              <div key={d.k} className="flex flex-1 flex-col items-center gap-1">
                <span className={clsx("h-2 w-full rounded-full", d.on ? "bg-[#fb923c] shadow-[0_0_8px_#fb923c]" : "bg-white/8")} />
                <span className="text-[9px] text-ink-faint">{d.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* badges */}
      <div className="mt-4 border-t border-line pt-3">
        <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-faint">
          Badges · {earned.length}/{BADGES.length}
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
                whileHover={{ y: -2 }}
                title={`${b.name}: ${b.desc}`}
                className={clsx("flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px]", has ? "border-gold/50 bg-gold/10 text-[#fde68a] shadow-[0_0_14px_-6px_#facc15]" : "border-line text-ink-faint")}
              >
                <span className={clsx(!has && "opacity-40 grayscale")}>{b.icon}</span>
                {b.name}
                {!has && showAll && <span className="hidden text-[10px] text-ink-faint sm:inline">· {b.desc}</span>}
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
