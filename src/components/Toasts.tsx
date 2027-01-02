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
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10, transition: { duration: 0.15 } }}
            transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
            className={clsx(
              "pointer-events-auto relative flex w-full max-w-sm items-center gap-3 overflow-hidden rounded-2xl border p-3 text-left shadow-pop",
              "border-line bg-[var(--panel)]",
            )}
          >
            <span aria-hidden className="w-7 shrink-0 text-center text-xl">{t.icon}</span>
            <span className="min-w-0 flex-1">
              <span className={clsx("block text-sm font-semibold", "text-ink")}>{t.title}</span>
              {t.body && <span className="line-clamp-2 text-sm leading-snug text-ink-dim">{t.body}</span>}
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
