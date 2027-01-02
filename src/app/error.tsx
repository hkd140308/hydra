"use client";

import { useEffect } from "react";
import HydraMark from "@/components/HydraMark";

/**
 * Shown instead of a blank crash page. The usual cause is a new version arriving while an old page was open,
 * so that case reloads by itself, once a minute at most.
 */
export default function ErrorPage({ error }: { error: Error }) {
  useEffect(() => {
    if (!/chunk|dynamically imported module|importing a module/i.test(`${error.name} ${error.message}`)) return;
    try {
      const last = Number(sessionStorage.getItem("hydra-reload") ?? 0);
      if (Date.now() - last < 60_000) return;
      sessionStorage.setItem("hydra-reload", String(Date.now()));
      location.reload();
    } catch {}
  }, [error]);

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-abyss-0 px-6 text-center">
      <HydraMark size={64} />
      <h1 className="mt-5 font-display text-2xl font-semibold text-ink">Hydra needs a refresh</h1>
      <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-ink-dim">Something went wrong on this page. Chats saved on this device are still here.</p>
      <button onClick={() => location.reload()} className="press mt-6 min-h-11 rounded-full bg-glow px-6 text-[15px] font-semibold text-abyss-0 hover:bg-glow-soft">
        Refresh Hydra
      </button>
    </main>
  );
}
