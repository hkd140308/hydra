"use client";

import { AnimatePresence, motion } from "framer-motion";
import clsx from "clsx";
import { useToasts } from "@/lib/toast";

/** Little notifications (memory saved, XP earned, badge unlocked). */
export default function Toasts() {
  const { toasts, dismiss } = useToasts();
  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-[90] flex flex-col items-center gap-2 px-3 sm:right-4 sm:left-auto sm:top-20 sm:items-end">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            role="status"
            onClick={() => dismiss(t.id)}
            initial={{ opacity: 0, y: -14, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 40, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 380, damping: 28 }}
            className={clsx(
              "pointer-events-auto relative flex w-full max-w-sm items-center gap-3 overflow-hidden rounded-2xl border p-3 text-left shadow-2xl backdrop-blur-xl",
              t.kind === "badge" ? "border-gold/60 bg-abyss-1" : "border-line bg-abyss-1",
            )}
          >
            {t.kind === "badge" && (
              <motion.span
                className="pointer-events-none absolute inset-0"
                style={{ background: "linear-gradient(110deg, transparent 30%, rgba(250,204,21,0.25) 50%, transparent 70%)" }}
                initial={{ x: "-100%" }}
                animate={{ x: "100%" }}
                transition={{ duration: 1.2, repeat: 2 }}
              />
            )}
            <motion.span
              className={clsx("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xl", t.kind === "badge" ? "bg-gold/20" : "bg-glow/15")}
              initial={{ rotate: -20, scale: 0.6 }}
              animate={{ rotate: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 300, damping: 12 }}
            >
              {t.icon}
            </motion.span>
            <span className="min-w-0 flex-1">
              <span className={clsx("block text-sm font-semibold", t.kind === "badge" ? "text-gold" : t.kind === "xp" ? "text-glow" : "text-ink")}>{t.title}</span>
              {t.body && <span className="block truncate text-xs text-ink-dim">{t.body}</span>}
            </span>
            {t.action && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  t.action!.run();
                  dismiss(t.id);
                }}
                className="tap relative flex items-center rounded-lg px-3 py-2 text-sm font-semibold text-glow hover:bg-glow/10"
              >
                {t.action.label}
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
