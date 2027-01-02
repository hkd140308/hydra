"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { BookOpenText, EyeOff, Gauge, PanelRight, CloudCheck, CloudOff, Download, Loader2, LogIn, LogOut, Plus, Search, Settings, Trash2, X } from "lucide-react";
import clsx from "clsx";
import { useHydra, type Chat } from "@/lib/store";
import { getPersona } from "@/lib/personas";
import { stopSpeaking } from "@/lib/voice";
import { useAuth, signOut, displayName, avatarUrl } from "@/lib/auth";
import { useStudy, useView } from "@/lib/study";
import { DepthSwitch, ThemeSwatches } from "./ThemePicker";
import HydraMark, { PersonaMark } from "./HydraMark";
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
  const nav = "flex press min-h-10 w-full items-center gap-3 rounded-xl px-3 text-[15px]";
  const navOn = "bg-abyss-3 font-semibold text-ink";
  const navOff = "text-ink-dim hover:bg-abyss-3/60 hover:text-ink";

  const removeChat = (c: Chat) => {
    deleteChat(c.id);
    toast({ icon: "🗑️", title: "Chat deleted", body: c.title, action: { label: "Undo", run: () => useHydra.setState((s) => ({ chats: [c, ...s.chats] })) } }, 7000);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 shrink-0 items-center gap-2.5 px-4">
        <HydraMark size={28} />
        <span className="font-display text-lg font-bold text-ink">Hydra</span>
        {onClose && (
          <button onClick={onClose} className="tap press -mr-2 ml-auto flex items-center rounded-lg p-2 text-ink-dim hover:bg-abyss-3/60" aria-label="Close menu">
            <X size={18} />
          </button>
        )}
      </div>

      {/* One scroll area for the menu and the chats, so chats stay reachable on short screens. */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="px-3">
        <div className="flex gap-1.5 pt-1">
          <button
            onClick={() => {
              stopSpeaking();
              setView("chat");
              setActive(null);
              onClose?.();
            }}
            className="press flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-glow px-3 text-[15px] font-semibold text-abyss-0 hover:bg-glow-soft"
          >
            <Plus size={17} strokeWidth={2.5} /> New chat
          </button>
          <button
            onClick={() => {
              stopSpeaking();
              setView("chat");
              useHydra.getState().newChat({ private: true });
              onClose?.();
            }}
            className="press flex min-h-11 items-center gap-2 rounded-xl border border-line px-3 text-[15px] text-ink-dim hover:bg-abyss-3/60 hover:text-ink"
            title="Private chat: not saved, synced or remembered"
          >
            <EyeOff size={16} /> Private
          </button>
        </div>

        <nav aria-label="Main" className="mt-4 space-y-px" data-tour="pillars">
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
              <p.icon size={17} />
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
            <BookOpenText size={17} /> Study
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

        <label className="mt-4 flex min-h-10 items-center gap-2 rounded-xl border border-line bg-abyss-0 pl-3 pr-1.5 focus-within:border-glow">
          <Search size={16} className="shrink-0 text-ink-faint" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search chats"
            className="w-full min-w-0 bg-transparent text-[15px] text-ink placeholder:text-ink-faint focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              useUI.getState().set({ palette: true });
              onClose?.();
            }}
            aria-label="Quick actions"
            title="Quick actions"
            className="press hit shrink-0 whitespace-nowrap rounded-md px-1.5 py-0.5 text-sm text-ink-faint hover:bg-abyss-3/60 hover:text-ink"
          >
            {/mac|iphone|ipad/i.test(navigator.userAgent) ? "⌘K" : "Ctrl K"}
          </button>
        </label>
      </div>

      <div className="mt-3 px-2 pb-2">
        {decks.length > 0 && !q && (
          <div className="mb-3">
            <div className="px-3 pb-1 pt-3 text-sm text-ink-faint">Study packs</div>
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
                    on ? "bg-abyss-3" : "hover:bg-abyss-3/60",
                  )}
                >
                  <BookOpenText size={16} className="shrink-0 text-ink-faint" />
                  <span className={clsx("truncate text-[15px]", on ? "text-ink" : "text-ink-dim")}>{d.title}</span>
                  {d.bestScore != null && <span className="ml-auto text-xs text-gold">{d.bestScore}%</span>}
                </button>
              );
            })}
          </div>
        )}
        {groups.length === 0 && (
          <div className="px-3 pt-4 text-sm leading-relaxed text-ink-faint">
            {q ? "No chats match your search." : "Your chats will be listed here."}
          </div>
        )}
        {groups.map(([label, list]) => (
          <div key={label} className="mb-3">
            <div className="px-3 pb-1 pt-3 text-sm text-ink-faint">{label}</div>
            {list.map((c) => {
              const p = getPersona(c.personaId);
              const on = c.id === activeId;
              return (
                <div
                  key={c.id}
                  className={clsx(
                    "group relative flex items-center rounded-xl transition",
                    on && view === "chat" ? "bg-abyss-3" : "hover:bg-abyss-3/60",
                  )}
                >
                  <button
                    onClick={() => {
                      stopSpeaking();
                      setView("chat");
                      setActive(c.id);
                      onClose?.();
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2.5 min-h-10 px-3 py-1.5 text-left"
                  >
                    {c.private ? <EyeOff size={16} className="shrink-0 text-ink-faint" aria-label="Private" /> : p.id !== "hydra" && <PersonaMark persona={p} size={18} />}
                    <span className={clsx("truncate text-[15px]", on ? "text-ink" : "text-ink-dim")}>{c.title}</span>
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

      <div className="space-y-1 border-t border-line p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        {onTokens && (
          <div className="flex items-center gap-2 pb-1">
            <div className="flex flex-1 rounded-xl border border-line p-0.5" role="radiogroup" aria-label="Reply language">
              {LANGUAGES.map((l) => (
                <button key={l.id} role="radio" aria-checked={lang === l.id} onClick={() => useHydra.getState().setSettings({ lang: l.id })} className={clsx("tap flex flex-1 items-center justify-center rounded-[10px] py-1.5 text-xs", lang === l.id ? "bg-abyss-3 font-semibold text-ink" : "text-ink-dim")}>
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
        <div data-tour="theme" className="flex items-center gap-2 pb-1">
          <DepthSwitch compact />
          <ThemeSwatches />
        </div>
        {active && active.messages.length > 0 && (
          <button
            onClick={() => exportChat(active)}
            className="press flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-[15px] text-ink-dim hover:bg-abyss-3/60 hover:text-ink"
          >
            <Download size={16} /> Export this chat
          </button>
        )}
        {pwa.canInstall && !pwa.installed && (
          <motion.button
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            onClick={() => void pwa.install()}
            className="flex w-full items-center gap-2.5 rounded-xl border border-line px-3 py-2.5 text-[15px] text-ink transition hover:bg-abyss-3/60"
          >
            <Download size={16} className="text-glow" /> Install Hydra app
            <span className="ml-auto text-xs text-ink-faint">{pwa.ios ? "iPhone" : "1 tap"}</span>
          </motion.button>
        )}
        <button
          onClick={() => {
            onOpenSettings();
            onClose?.();
          }}
          className="press flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-[15px] text-ink-dim hover:bg-abyss-3/60 hover:text-ink"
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
        className="group flex w-full items-center gap-3 rounded-2xl border border-glow/25 bg-white/[0.04] p-3 text-left transition hover:border-glow/50"
      >
        <LogIn size={17} className="shrink-0 text-ink-dim" />
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-medium leading-snug text-ink">Sign in to sync</div>
          <div className="text-sm leading-snug text-ink-faint">Your chats on every device</div>
        </div>
      </button>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-abyss-0 p-2.5">
      {avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatar} alt="" referrerPolicy="no-referrer" className="h-9 w-9 rounded-full object-cover" />
      ) : (
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-glow font-display text-sm font-bold text-abyss-0">
          {name.slice(0, 1).toUpperCase()}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm text-ink">{name}</div>
        <div className={clsx("flex items-center gap-1 text-xs", syncError ? "text-danger-soft" : "text-ink-faint")}>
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
        className="rounded-lg p-2 text-ink-faint transition hover:bg-abyss-3/60 hover:text-ink"
        aria-label="Sign out"
        title="Sign out"
      >
        <LogOut size={16} />
      </button>
    </div>
  );
}
