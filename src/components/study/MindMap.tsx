"use client";

import { memo, useMemo } from "react";
import { motion } from "framer-motion";
import type { MapNode } from "@/lib/study";

const COLORS = ["#3ef2e0", "#a78bfa", "#60a5fa", "#facc15", "#f472b6", "#86efac", "#fb923c"];
const COL_X = [0, 250, 500];
const NODE_W = [190, 200, 230];
const ROW_H = 54;

interface Placed {
  key: string;
  label: string;
  depth: number;
  x: number;
  y: number;
  color: string;
  parent?: string;
}

/** A left-to-right tree: topic → branches → leaves, with glowing curved links. */
function MindMap({ root }: { root: MapNode }) {
  const { nodes, height } = useMemo(() => {
    const out: Placed[] = [];
    let row = 0;
    const branches = root.children ?? [];
    const bYs: number[] = [];
    branches.forEach((b, bi) => {
      const color = COLORS[bi % COLORS.length];
      const leaves = b.children ?? [];
      const ys: number[] = [];
      if (!leaves.length) {
        ys.push(row * ROW_H + ROW_H / 2);
        row += 1;
      }
      leaves.forEach((l, li) => {
        const y = row * ROW_H + ROW_H / 2;
        ys.push(y);
        out.push({ key: `l${bi}-${li}`, label: l.label, depth: 2, x: COL_X[2], y, color, parent: `b${bi}` });
        row += 1;
      });
      const by = ys.reduce((a, v) => a + v, 0) / ys.length;
      bYs.push(by);
      out.push({ key: `b${bi}`, label: b.label, depth: 1, x: COL_X[1], y: by, color, parent: "root" });
      row += 0.35; // breathing room between branch groups
    });
    const ry = bYs.length ? bYs.reduce((a, v) => a + v, 0) / bYs.length : ROW_H / 2;
    out.push({ key: "root", label: root.label, depth: 0, x: COL_X[0], y: ry, color: "#ffffff" });
    return { nodes: out, height: Math.max(ROW_H * 2, row * ROW_H) };
  }, [root]);

  const byKey = Object.fromEntries(nodes.map((n) => [n.key, n]));
  const width = COL_X[2] + NODE_W[2] + 10;

  return (
    <>
      <StackedMap root={root} />
    <div className="-mx-1 hidden overflow-x-auto pb-2 sm:block">
      <div className="relative" style={{ width, height }}>
        <svg className="absolute inset-0" width={width} height={height} aria-hidden>
          {nodes
            .filter((n) => n.parent)
            .map((n, i) => {
              const p = byKey[n.parent!];
              const x1 = p.x + NODE_W[p.depth];
              const x2 = n.x;
              const mx = (x1 + x2) / 2;
              return (
                <motion.path
                  key={n.key}
                  d={`M ${x1} ${p.y} C ${mx} ${p.y}, ${mx} ${n.y}, ${x2} ${n.y}`}
                  fill="none"
                  stroke={n.color}
                  strokeOpacity={n.depth === 1 ? 0.75 : 0.45}
                  strokeWidth={n.depth === 1 ? 2.2 : 1.4}
                  style={{ filter: `drop-shadow(0 0 4px ${n.color})` }}
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.7, delay: 0.1 + i * 0.03 }}
                />
              );
            })}
        </svg>
        {nodes.map((n, i) => (
          <motion.div
            key={n.key}
            initial={{ opacity: 0, scale: 0.85, x: -10 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            transition={{ delay: n.depth * 0.25 + i * 0.015 }}
            className="absolute flex items-center rounded-2xl px-3 text-left leading-tight"
            style={{
              left: n.x,
              top: n.y - (n.depth === 0 ? 26 : 19),
              width: NODE_W[n.depth],
              minHeight: n.depth === 0 ? 52 : 38,
              background:
                n.depth === 0
                  ? "linear-gradient(135deg, rgba(62,242,224,0.35), rgba(167,139,250,0.35))"
                  : n.depth === 1
                    ? `${n.color}24`
                    : "rgba(255,255,255,0.035)",
              border: `1px solid ${n.depth === 0 ? "rgba(62,242,224,0.7)" : n.color + (n.depth === 1 ? "88" : "40")}`,
              boxShadow: n.depth < 2 ? `0 0 24px -8px ${n.depth === 0 ? "#3ef2e0" : n.color}` : undefined,
            }}
          >
            <span
              className={
                n.depth === 0
                  ? "font-display text-[15px] font-semibold text-[var(--prose-strong)]"
                  : n.depth === 1
                    ? "text-[13px] font-semibold text-ink"
                    : "text-[12.5px] text-ink-dim"
              }
            >
              {n.label}
            </span>
          </motion.div>
        ))}
      </div>
    </div>
    </>
  );
}

/** Phone layout: topic on top, branches as glowing cards, leaves as chips. */
function StackedMap({ root }: { root: MapNode }) {
  return (
    <div className="sm:hidden">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="mx-auto w-fit rounded-2xl border border-glow/70 px-5 py-3 text-center font-display text-base font-semibold text-[var(--prose-strong)] shadow-[0_0_30px_-8px_#3ef2e0]"
        style={{ background: "linear-gradient(135deg, rgba(62,242,224,0.35), rgba(167,139,250,0.35))" }}
      >
        {root.label}
      </motion.div>
      <div className="relative mt-3 space-y-3 pl-5">
        <div className="absolute bottom-4 left-2 top-0 w-px bg-gradient-to-b from-glow/70 via-glow-2/40 to-transparent" />
        {(root.children ?? []).map((b, bi) => {
          const color = COLORS[bi % COLORS.length];
          return (
            <motion.div
              key={bi}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.15 + bi * 0.08 }}
              className="relative"
            >
              <span
                className="absolute -left-[15px] top-4 h-2.5 w-2.5 rounded-full"
                style={{ background: color, boxShadow: `0 0 10px ${color}` }}
              />
              <div
                className="rounded-2xl border p-3"
                style={{ borderColor: color + "66", background: color + "14", boxShadow: `0 0 24px -12px ${color}` }}
              >
                <div className="text-sm font-semibold text-ink">{b.label}</div>
                {!!b.children?.length && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {b.children.map((l, li) => (
                      <span
                        key={li}
                        className="rounded-full border px-2.5 py-1 text-[12px] text-ink-dim"
                        style={{ borderColor: color + "40", background: "rgba(255,255,255,0.03)" }}
                      >
                        {l.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

export default memo(MindMap);
