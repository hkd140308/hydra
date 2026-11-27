"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Download, LogIn, MessageSquare, Plus, Search, Settings, Trash2, X } from "lucide-react";
import clsx from "clsx";
import { useHydra, type Chat } from "@/lib/store";
import { getPersona } from "@/lib/personas";
import { stopSpeaking } from "@/lib/voice";

function groupLabel(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const days = Math.floor((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "This week";
  return "Older";
}

function exportChat(chat: Chat) {
  const p = getPersona(chat.personaId);
  const md =
    `# ${chat.title}\n\n_Exported from Hydra · ${new Date().toLocaleString()}_\n\n` +
    chat.messages.map((m) => `**${m.role === "user" ? "You" : p.name}:**\n\n${m.content}\n`).join("\n---\n\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
  a.download = `hydra-${chat.title.replace(/[^\w]+/g, "-").slice(0, 40) || "chat"}.md`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function Sidebar({ onClose, onOpenSettings }: { onClose?: () => void; onOpenSettings: () => void }) {
  const chats = useHydra((s) => s.chats);
  const activeId = useHydra((s) => s.activeId);
  const setActive = useHydra((s) => s.setActive);
  const deleteChat = useHydra((s) => s.deleteChat);
  const [q, setQ] = useState("");

  const groups = useMemo(() => {
    const ql = q.toLowerCase();
    const list = chats
      .filter((c) => c.messages.length > 0)
      .filter((c) => !ql || c.title.toLowerCase().includes(ql) || c.messages.some((m) => m.content.toLowerCase().includes(ql)))
      .sort((a, b) => b.updatedAt - a.updatedAt);
    const g: Record<string, Chat[]> = {};
    for (const c of list) (g[groupLabel(c.updatedAt)] ??= []).push(c);
    return Object.entries(g);
  }, [chats, q]);

  const active = chats.find((c) => c.id === activeId);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 pb-3 pt-4">
        <div className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/hydra.svg" alt="" className="h-9 w-9 rounded-xl shadow-[0_0_20px_rgba(62,242,224,0.35)]" />
          <div>
            <div className="hydra-title text-lg font-extrabold leading-none tracking-[0.18em]">HYDRA</div>
            <div className="mt-1 text-[10px] uppercase tracking-[0.25em] text-ink-faint">Many heads · one mind</div>
          </div>
        </div>
        {onClose && (
          <button onClick={onClose} className="rounded-lg p-2 text-ink-dim hover:bg-white/5" aria-label="Close menu">
            <X size={18} />
          </button>
        )}
      </div>

      <div className="px-3">
        <motion.button
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => {
            stopSpeaking();
            setActive(null);
            onClose?.();
          }}
          className="group flex w-full items-center gap-2.5 rounded-2xl border border-glow/30 bg-gradient-to-r from-glow/15 to-glow-2/10 px-3.5 py-3 text-sm font-medium text-ink shadow-[0_0_30px_-10px_rgba(62,242,224,0.6)] transition hover:border-glow/60"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-glow text-abyss-0">
            <Plus size={15} strokeWidth={3} />
          </span>
          New conversation
        </motion.button>

        <label className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-white/[0.03] px-3 py-2 text-sm focus-within:border-glow/40">
          <Search size={15} className="text-ink-faint" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search chats"
            className="w-full bg-transparent text-ink placeholder:text-ink-faint focus:outline-none"
          />
        </label>
      </div>

      <div className="mt-3 flex-1 overflow-y-auto px-2 pb-2">
        {groups.length === 0 && (
          <div className="mx-2 mt-6 rounded-2xl border border-dashed border-line p-4 text-center text-xs leading-relaxed text-ink-faint">
            {q ? "No chats match your search." : "Your conversations will surface here, glowing in the deep."}
          </div>
        )}
        {groups.map(([label, list]) => (
          <div key={label} className="mb-3">
            <div className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-faint">{label}</div>
            {list.map((c) => {
              const p = getPersona(c.personaId);
              const on = c.id === activeId;
              return (
                <div
                  key={c.id}
                  className={clsx(
                    "group relative flex items-center rounded-xl transition",
                    on ? "bg-white/[0.06]" : "hover:bg-white/[0.035]",
                  )}
                >
                  {on && (
                    <motion.span
                      layoutId="active-chat"
                      className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-glow shadow-[0_0_10px_#3ef2e0]"
                    />
                  )}
                  <button
                    onClick={() => {
                      stopSpeaking();
                      setActive(c.id);
                      onClose?.();
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2.5 text-left"
                  >
                    <span className="text-base leading-none">{p.emoji}</span>
                    <span className={clsx("truncate text-[13px]", on ? "text-ink" : "text-ink-dim")}>{c.title}</span>
                  </button>
                  <button
                    onClick={() => deleteChat(c.id)}
                    className="mr-1.5 rounded-lg p-1.5 text-ink-faint opacity-100 transition hover:bg-danger/15 hover:text-danger sm:opacity-0 sm:group-hover:opacity-100"
                    aria-label={`Delete ${c.title}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="space-y-1 border-t border-line p-3">
        {active && active.messages.length > 0 && (
          <button
            onClick={() => exportChat(active)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-ink-dim transition hover:bg-white/5 hover:text-ink"
          >
            <Download size={16} /> Export this chat
          </button>
        )}
        <button
          onClick={() => {
            onOpenSettings();
            onClose?.();
          }}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-ink-dim transition hover:bg-white/5 hover:text-ink"
        >
          <Settings size={16} /> Voices & settings
        </button>
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-white/[0.03] p-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-glow-2 to-glow text-abyss-0">
            <MessageSquare size={16} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm text-ink">Guest diver</div>
            <div className="text-[11px] text-ink-faint">Chats saved on this device</div>
          </div>
          <span title="Sign-in arrives with Supabase" className="rounded-lg p-2 text-ink-faint">
            <LogIn size={16} />
          </span>
        </div>
      </div>
    </div>
  );
}
