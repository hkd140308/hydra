"use client";

import { Brain, FlaskConical, Menu, MessageCircle, Workflow } from "lucide-react";
import clsx from "clsx";
import { useView, type View } from "@/lib/view";
import { useLab } from "@/lib/lab";

export const PILLARS = [
  { id: "research", label: "Research Lab", short: "Research", icon: FlaskConical },
  { id: "workspace", label: "Workspace", short: "Workspace", icon: Workflow },
  { id: "memory", label: "Memory", short: "Memory", icon: Brain },
] as const;

/** Does a pillar have something waiting for the user, or work under way? */
export function usePillarState(id: View): "you" | "busy" | null {
  return useLab((s) => {
    const kind = id === "research" ? "research" : id === "workspace" ? "mission" : null;
    let busy: "busy" | null = null;
    for (const i of s.items) {
      if (i.kind === "doc" || i.kind !== kind) continue;
      if (i.status === "waiting") return "you";
      if (i.status === "running" || i.status === "planning") busy = "busy";
    }
    return busy;
  });
}

export function PillarDot({ id }: { id: View }) {
  const st = usePillarState(id);
  if (!st) return null;
  return <span role="status" aria-label={st === "you" ? "Needs your OK" : "Working"} className={clsx("h-2 w-2 rounded-full", st === "you" ? "bg-gold" : "animate-pulse bg-glow")} />;
}

export default function PhoneNav({ onMore }: { onMore: () => void }) {
  const view = useView((s) => s.view);
  const setView = useView((s) => s.setView);
  const tabs = [{ id: "chat" as const, short: "Chat", icon: MessageCircle }, ...PILLARS];
  return (
    <nav aria-label="Main" className="phone-nav relative z-20 flex shrink-0 border-t border-line bg-[var(--panel)] pb-[env(safe-area-inset-bottom)] lg:hidden">
      {tabs.map((t) => (
        <button key={t.id} onClick={() => setView(t.id)} aria-current={view === t.id ? "page" : undefined} className={clsx("relative flex min-h-[52px] flex-1 flex-col items-center justify-center gap-1 text-[11px]", view === t.id ? "font-semibold text-glow" : "text-ink-dim")}>
          <t.icon size={20} strokeWidth={view === t.id ? 2.3 : 1.8} />
          {t.short}
          {t.id !== "chat" && (
            <span className="absolute right-[calc(50%-16px)] top-1.5">
              <PillarDot id={t.id} />
            </span>
          )}
        </button>
      ))}
      <button onClick={onMore} className={clsx("flex min-h-[52px] flex-1 flex-col items-center justify-center gap-1 text-[11px]", view === "study" ? "font-semibold text-glow" : "text-ink-dim")}>
        <Menu size={20} strokeWidth={1.8} />
        More
      </button>
    </nav>
  );
}
