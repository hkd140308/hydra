"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { BookOpenText, Command, EyeOff, Gauge, PanelRight, CloudCheck, CloudOff, Download, Loader2, LogIn, LogOut, Plus, Search, Settings, Trash2, X } from "lucide-react";
import clsx from "clsx";
import { useHydra, type Chat } from "@/lib/store";
import { getPersona } from "@/lib/personas";
import { stopSpeaking } from "@/lib/voice";
import { useAuth, signOut, displayName, avatarUrl } from "@/lib/auth";
import { useStudy, useView } from "@/lib/study";
import { DepthSwitch, ThemeSwatches } from "./ThemePicker";
import { PillarDot, PILLARS } from "./PhoneNav";
import { useCanvas, useLab } from "@/lib/lab";
import { LANGUAGES } from "@/lib/personas";
import { toast } from "@/lib/toast";
import { useUI } from "@/lib/ui";
import { usePwa } from "@/lib/pwa";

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

export default function Sidebar({ onClose, onOpenSettings, onTokens }: { onClose?: () => void; onOpenSettings: () => void; onTokens?: () => void }) {
  const chats = useHydra((s) => s.chats);
  const activeId = useHydra((s) => s.activeId);
  const setActive = useHydra((s) => s.setActive);
  const deleteChat = useHydra((s) => s.deleteChat);
  const [q, setQ] = useState("");
  const view = useView((s) => s.view);
  const pwa = usePwa();
  const memoryCount = useHydra((s) => (s.settings.memoryOn === false ? 0 : (s.settings.memories ?? []).length));
  const lang = useHydra((s) => s.settings.lang);
  const docCount = useLab((s) => s.items.filter((i) => i.kind === "doc").length);
  const setView = useView((s) => s.setView);
  const decks = useStudy((s) => s.decks);
  const activeDeck = useStudy((s) => s.activeId);
  const setDeck = useStudy((s) => s.setActive);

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
  const nav = "flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3 text-sm transition-colors";
  const navOn = "bg-glow/12 font-semibold text-ink";
  const navOff = "text-ink-dim hover:bg-white/5 hover:text-ink";

  const removeChat = (c: Chat) => {
    deleteChat(c.id);
    toast({ icon: "🗑️", title: "Chat deleted", body: c.title, action: { label: "Undo", run: () => useHydra.setState((s) => ({ chats: [c, ...s.chats] })) } }, 7000);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 pb-3 pt-4">
        <div className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/hydra.svg" alt="" className="h-9 w-9 rounded-xl shadow-[0_0_20px_rgb(var(--glow-rgb)/0.35)]" />
          <div>
            <div className="hydra-title text-lg font-extrabold leading-none tracking-[0.18em]">HYDRA</div>
            <div className="mt-1 text-[10px] uppercase tracking-[0.25em] text-ink-faint">Many heads · one mind</div>
          </div>
        </div>
        {onClose && (
          <button onClick={onClose} className="tap flex items-center rounded-lg p-2 text-ink-dim hover:bg-white/5" aria-label="Close menu">
            <X size={18} />
          </button>
        )}
      </div>

      {/* One scroll area for the menu and the chats, so chats stay reachable on short screens. */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="px-3">
        <motion.button
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => {
            stopSpeaking();
            setView("chat");
            setActive(null);
            onClose?.();
          }}
          className="group flex w-full items-center gap-2.5 rounded-2xl border border-glow/30 bg-gradient-to-r from-glow/15 to-glow-2/10 px-3.5 py-3 text-sm font-medium text-ink shadow-[0_0_30px_-10px_rgb(var(--glow-rgb)/0.6)] transition hover:border-glow/60"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-glow text-abyss-0">
            <Plus size={15} strokeWidth={3} />
          </span>
          New conversation
        </motion.button>
        <button
          onClick={() => {
            stopSpeaking();
            setView("chat");
            useHydra.getState().newChat({ private: true });
            onClose?.();
          }}
          className="mt-1 flex min-h-[36px] w-full items-center gap-2.5 rounded-xl px-4 text-[13px] text-ink-faint transition-colors hover:bg-white/5 hover:text-ink"
        >
          <EyeOff size={15} /> Private chat
        </button>

        <nav aria-label="Main" className="mt-3 space-y-0.5" data-tour="pillars">
          {/* On phones these three are in the bottom bar already. */}
          {!onTokens && PILLARS.map((p) => (
            <button
              key={p.id}
              onClick={() => {
                stopSpeaking();
                setView(p.id);
                onClose?.();
              }}
              aria-current={view === p.id ? "page" : undefined}
              className={clsx(nav, view === p.id ? navOn : navOff)}
            >
              <p.icon size={17} className={view === p.id ? "text-glow" : ""} />
              {p.label}
              <span className="ml-auto flex items-center gap-2 text-xs text-ink-faint">
                {p.id === "memory" && memoryCount > 0 && memoryCount}
                <PillarDot id={p.id} />
              </span>
            </button>
          ))}
          <button
            data-tour="study"
            onClick={() => {
              stopSpeaking();
              setView("study");
              setDeck(null);
              onClose?.();
            }}
            aria-current={view === "study" ? "page" : undefined}
            className={clsx(nav, view === "study" ? navOn : navOff)}
          >
            <BookOpenText size={17} className={view === "study" ? "text-glow" : ""} /> Study
          </button>
          <button
            onClick={() => {
              useCanvas.getState().show(null);
              onClose?.();
            }}
            className={clsx(nav, navOff)}
          >
            <PanelRight size={17} /> Canvas
            {docCount > 0 && <span className="ml-auto text-xs text-ink-faint">{docCount}</span>}
          </button>
        </nav>

        <label className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-white/[0.03] px-3 py-2 text-sm focus-within:border-glow/40">
          <Search size={15} className="text-ink-faint" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search chats"
            className="w-full bg-transparent text-ink placeholder:text-ink-faint focus:outline-none"
          />
        </label>
        <button
          onClick={() => {
            useUI.getState().set({ palette: true });
            onClose?.();
          }}
          className="mt-2 flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-[12px] text-ink-faint transition hover:bg-white/5 hover:text-ink"
        >
          <Command size={13} /> Quick actions
          <kbd className="ml-auto rounded-md border border-line px-1.5 font-mono text-[10px]">{/mac|iphone|ipad/i.test(navigator.userAgent) ? "⌘ K" : "Ctrl K"}</kbd>
        </button>
      </div>

      <div className="mt-3 px-2 pb-2">
        {decks.length > 0 && !q && (
          <div className="mb-3">
            <div className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-faint">Study packs</div>
            {decks.slice(0, 6).map((d) => {
              const on = view === "study" && d.id === activeDeck;
              return (
                <button
                  key={d.id}
                  onClick={() => {
                    stopSpeaking();
                    setView("study");
                    setDeck(d.id);
                    onClose?.();
                  }}
                  className={clsx(
                    "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition",
                    on ? "bg-glow-2/15" : "hover:bg-white/[0.035]",
                  )}
                >
                  <span className="text-base leading-none">📚</span>
                  <span className={clsx("truncate text-[13px]", on ? "text-ink" : "text-ink-dim")}>{d.title}</span>
                  {d.bestScore != null && <span className="ml-auto text-[10px] text-gold">{d.bestScore}%</span>}
                </button>
              );
            })}
          </div>
        )}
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
                    on && view === "chat" ? "bg-white/[0.06]" : "hover:bg-white/[0.035]",
                  )}
                >
                  {on && (
                    <motion.span
                      layoutId="active-chat"
                      className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-glow shadow-[0_0_10px_var(--glow)]"
                    />
                  )}
                  <button
                    onClick={() => {
                      stopSpeaking();
                      setView("chat");
                      setActive(c.id);
                      onClose?.();
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2.5 text-left"
                  >
                    {c.private ? <EyeOff size={16} className="shrink-0 text-ink-faint" aria-label="Private" /> : <span className="text-base leading-none">{p.emoji}</span>}
                    <span className={clsx("truncate text-[13px]", on ? "text-ink" : "text-ink-dim")}>{c.title}</span>
                  </button>
                  <button
                    onClick={() => removeChat(c)}
                    className="mr-1.5 tap flex items-center rounded-lg p-1.5 text-ink-faint opacity-100 transition hover:bg-danger/15 hover:text-danger sm:opacity-0 sm:group-hover:opacity-100"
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
      </div>

      <div className="space-y-1 border-t border-line p-3">
        {onTokens && (
          <div className="flex items-center gap-2 pb-1">
            <div className="flex flex-1 rounded-xl border border-line p-0.5" role="radiogroup" aria-label="Reply language">
              {LANGUAGES.map((l) => (
                <button key={l.id} role="radio" aria-checked={lang === l.id} onClick={() => useHydra.getState().setSettings({ lang: l.id })} className={clsx("tap flex flex-1 items-center justify-center rounded-[10px] py-1.5 text-xs", lang === l.id ? "bg-glow/15 font-semibold text-glow" : "text-ink-dim")}>
                  {l.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => {
                onTokens();
                onClose?.();
              }}
              aria-label="Open token dashboard"
              className="tap flex items-center rounded-xl border border-line px-3 text-ink-dim"
            >
              <Gauge size={17} />
            </button>
          </div>
        )}
        <div data-tour="theme" className="space-y-2 pb-1">
          <DepthSwitch />
          <ThemeSwatches />
        </div>
        {active && active.messages.length > 0 && (
          <button
            onClick={() => exportChat(active)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-ink-dim transition hover:bg-white/5 hover:text-ink"
          >
            <Download size={16} /> Export this chat
          </button>
        )}
        {pwa.canInstall && !pwa.installed && (
          <motion.button
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            onClick={() => void pwa.install()}
            className="flex w-full items-center gap-2.5 rounded-xl border border-glow/30 bg-glow/10 px-3 py-2.5 text-sm text-ink transition hover:bg-glow/15"
          >
            <Download size={16} className="text-glow" /> Install Hydra app
            <span className="ml-auto text-[10px] text-ink-faint">{pwa.ios ? "iPhone" : "1 tap"}</span>
          </motion.button>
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
        <div data-tour="account">
          <AccountCard onClose={onClose} />
        </div>
      </div>
    </div>
  );
}

function AccountCard({ onClose }: { onClose?: () => void }) {
  const { user, ready, syncing, syncError, openAuth } = useAuth();
  const name = displayName(user);
  const avatar = avatarUrl(user);

  if (!user) {
    return (
      <button
        onClick={() => {
          openAuth("signin");
          onClose?.();
        }}
        disabled={!ready}
        className="group flex w-full items-center gap-3 rounded-2xl border border-glow/25 bg-gradient-to-r from-glow/10 to-glow-2/10 p-3 text-left transition hover:border-glow/50"
      >
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-glow-2 to-glow text-abyss-0">
          <LogIn size={16} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium text-ink">Sign in to sync</div>
          <div className="text-[11px] text-ink-faint">Your chats on every device</div>
        </div>
      </button>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-white/[0.03] p-3">
      {avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatar} alt="" referrerPolicy="no-referrer" className="h-9 w-9 rounded-full object-cover ring-2 ring-glow/40" />
      ) : (
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-glow-2 to-glow font-display text-sm font-bold text-abyss-0">
          {name.slice(0, 1).toUpperCase()}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm text-ink">{name}</div>
        <div className={clsx("flex items-center gap-1 text-[11px]", syncError ? "text-danger-soft" : "text-ink-faint")}>
          {syncing ? (
            <>
              <Loader2 size={11} className="animate-spin" /> Syncing…
            </>
          ) : syncError ? (
            <span className="flex items-center gap-1 truncate" title={syncError}>
              <CloudOff size={11} /> {syncError}
            </span>
          ) : (
            <>
              <CloudCheck size={11} className="text-glow" /> Synced across devices
            </>
          )}
        </div>
      </div>
      <button
        onClick={() => void signOut()}
        className="rounded-lg p-2 text-ink-faint transition hover:bg-white/5 hover:text-ink"
        aria-label="Sign out"
        title="Sign out"
      >
        <LogOut size={16} />
      </button>
    </div>
  );
}
