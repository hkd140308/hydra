"use client";

import { useMemo, useState } from "react";
import { List, Network, Pencil, Pin, Plus, Trash2, X } from "lucide-react";
import clsx from "clsx";
import { ago, Btn, Grow, Page, PageTitle } from "./bits";
import { addMemory, forgetAllMemories, removeMemory, updateMemory } from "@/lib/memory";
import { GENERAL, kindOf, KINDS, layoutGraph, memoryLinks, spaceOf, spacesOf } from "@/lib/memoryGraph";
import { useHydra, type MemoryFact, type MemoryKind } from "@/lib/store";
import { inkOf } from "@/lib/theme";
import { useView } from "@/lib/view";

const NONE: MemoryFact[] = [];
const kindInfo = (m: MemoryFact) => KINDS.find((k) => k.id === kindOf(m))!;

export default function MemoryView() {
  const all = useHydra((s) => s.settings.memories) ?? NONE;
  const on = useHydra((s) => s.settings.memoryOn !== false);
  const made = useHydra((s) => s.settings.spaces);
  const using = useHydra((s) => s.settings.space ?? GENERAL);
  const set = useHydra((s) => s.setSettings);
  const spaces = useMemo(() => spacesOf(all, made), [all, made]);
  const [space, setSpace] = useState<string | null>(null);
  const [graph, setGraph] = useState(false);
  const [draft, setDraft] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [q, setQ] = useState("");

  const shown = all.filter((m) => (!space || spaceOf(m) === space) && (!q || m.text.toLowerCase().includes(q.toLowerCase())));
  const pickedFact = all.find((m) => m.id === picked);

  const newSpace = () => {
    const name = prompt("Name the space, e.g. College or Work")?.trim().slice(0, 30);
    if (!name || spaces.some((s) => s.toLowerCase() === name.toLowerCase())) return;
    set({ spaces: [...(made ?? []), name] });
    setSpace(name);
  };
  const dropSpace = (name: string) => {
    if (!confirm(`Remove the space "${name}"? Its memories move to General, where every chat can use them.`)) return;
    for (const m of all) if (spaceOf(m) === name) updateMemory(m.id, { space: undefined });
    set({ spaces: (made ?? []).filter((s) => s !== name), ...(using === name ? { space: undefined } : {}) });
    setSpace(null);
  };

  return (
    <Page wide={graph}>
      <PageTitle title="Memory">Everything Hydra knows about you, where it came from, and which chats may use it. Change or remove any of it.</PageTitle>

      <div className="panel divide-y divide-line px-4">
        <label className="flex cursor-pointer items-center justify-between gap-4 py-3.5">
          <span>
            <span className="block text-[15px] text-ink">Remember things about me</span>
            <span className="block text-sm text-ink-faint">Off means nothing new is saved and nothing here is used.</span>
          </span>
          <input type="checkbox" role="switch" checked={on} onChange={(e) => set({ memoryOn: e.target.checked })} className="h-5 w-5 shrink-0 accent-[var(--glow)]" />
        </label>
        <label className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3.5">
          <span>
            <span className="block text-[15px] text-ink">New chats use</span>
            <span className="block text-sm text-ink-faint">A chat sees General and its own space, never the others.</span>
          </span>
          <select value={using} onChange={(e) => set({ space: e.target.value === GENERAL ? undefined : e.target.value })} className="field !w-auto bg-abyss-1 !py-2">
            {spaces.map((s) => (
              <option key={s} value={s}>
                {s === GENERAL ? "General only" : `General and ${s}`}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-1" role="group" aria-label="Spaces">
        {[null, ...spaces].map((s) => (
          <button key={s ?? "all"} onClick={() => setSpace(s)} aria-pressed={space === s} className={clsx("tap flex items-center rounded-xl px-3 py-2 text-sm transition-colors", space === s ? "bg-glow/15 font-semibold text-glow" : "text-ink-dim hover:bg-white/5 hover:text-ink")}>
            {s ?? "All"}
            <span className="ml-1.5 text-xs opacity-70">{s ? all.filter((m) => spaceOf(m) === s).length : all.length}</span>
          </button>
        ))}
        <Btn kind="quiet" onClick={newSpace}>
          <Plus size={15} /> New space
        </Btn>
        {space && space !== GENERAL && (
          <Btn kind="danger" onClick={() => dropSpace(space)}>
            Remove space
          </Btn>
        )}
      </div>

      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          addMemory(draft, { space: space && space !== GENERAL ? space : undefined });
          setDraft("");
        }}
      >
        <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={160} aria-label="Something to remember" placeholder={`Add to ${space ?? GENERAL}, e.g. My exam is on 15 March`} className="field" />
        <Btn kind="main" type="submit" disabled={!draft.trim()}>
          Add
        </Btn>
      </form>

      {all.length > 0 && (
        <div className="mt-6 flex items-center gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search memories" placeholder="Search memories" className="field !py-2" />
          <div className="flex shrink-0 rounded-xl border border-line p-0.5" role="group" aria-label="View">
            {[
              { on: !graph, set: () => setGraph(false), icon: List, label: "List" },
              { on: graph, set: () => setGraph(true), icon: Network, label: "Graph" },
            ].map((v) => (
              <button key={v.label} onClick={v.set} aria-pressed={v.on} className={clsx("tap flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-sm", v.on ? "bg-glow/15 font-semibold text-glow" : "text-ink-dim")}>
                <v.icon size={15} /> {v.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {shown.length === 0 ? (
        <p className="mt-8 text-center text-[15px] leading-relaxed text-ink-dim">
          {q ? "No memory matches that." : all.length ? "Nothing in this space yet." : 'Nothing yet. Add something above, or tell Hydra in a chat: "remember that I study CSE".'}
        </p>
      ) : graph ? (
        <>
          <Graph list={shown} picked={picked} onPick={setPicked} />
          {pickedFact && (
            <div className="panel mt-3 px-4">
              <Item key={pickedFact.id} m={pickedFact} spaces={spaces} />
            </div>
          )}
        </>
      ) : (
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {[...shown]
            .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.createdAt - a.createdAt)
            .map((m) => (
              <li key={m.id}>
                <Item m={m} spaces={spaces} />
              </li>
            ))}
        </ul>
      )}

      {all.length > 0 && (
        <Btn kind="danger" className="mt-6" onClick={() => confirm("Forget everything Hydra remembers about you, in every space? This can't be undone.") && forgetAllMemories()}>
          <Trash2 size={15} /> Forget everything
        </Btn>
      )}
    </Page>
  );
}

function Item({ m, spaces }: { m: MemoryFact; spaces: string[] }) {
  const [edit, setEdit] = useState(false);
  const [text, setText] = useState(m.text);
  const chatExists = useHydra((s) => !!m.from?.chatId && s.chats.some((c) => c.id === m.from!.chatId));
  const k = kindInfo(m);
  const save = () => {
    if (text.trim()) updateMemory(m.id, { text: text.replace(/\s+/g, " ").trim().slice(0, 160) });
    setEdit(false);
  };
  if (edit)
    return (
      <div className="space-y-2 py-3">
        <Grow value={text} onChange={setText} autoFocus maxLength={160} aria-label="Edit memory" />
        <div className="flex flex-wrap gap-2">
          <select value={kindOf(m)} onChange={(e) => updateMemory(m.id, { kind: e.target.value as MemoryKind })} aria-label="Kind" className="field !w-auto bg-abyss-1 !py-2">
            {KINDS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
          <select value={spaceOf(m)} onChange={(e) => updateMemory(m.id, { space: e.target.value === GENERAL ? undefined : e.target.value })} aria-label="Space" className="field !w-auto bg-abyss-1 !py-2">
            {spaces.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <Btn kind="main" onClick={save}>
            Save
          </Btn>
          <Btn kind="quiet" aria-label="Cancel" onClick={() => (setText(m.text), setEdit(false))}>
            <X size={15} />
          </Btn>
        </div>
      </div>
    );
  return (
    <div className="flex items-start gap-2 py-3">
      <span aria-hidden className="mt-2 h-2 w-2 shrink-0 rounded-full" style={{ background: inkOf(k.color) }} />
      <div className="min-w-0 flex-1">
        <p className="break-words text-[15px] leading-relaxed text-ink">{m.text}</p>
        <p className="mt-0.5 text-xs text-ink-faint">
          {k.label}, {spaceOf(m)}, {ago(m.updatedAt ?? m.createdAt)}
          {m.from && ". "}
          {m.from &&
            (chatExists ? (
              <button
                onClick={() => {
                  useHydra.getState().setActive(m.from!.chatId!);
                  useView.getState().setView("chat");
                }}
                className="underline decoration-line underline-offset-2 hover:text-ink"
              >
                {m.from.label}
              </button>
            ) : (
              m.from.label
            ))}
        </p>
      </div>
      <div className="flex shrink-0">
        <Btn kind="quiet" className={clsx("!px-2", m.pinned && "!text-glow")} aria-pressed={!!m.pinned} aria-label={m.pinned ? "Unpin" : "Pin: always show this to Hydra"} title={m.pinned ? "Unpin" : "Pin: always use this one"} onClick={() => updateMemory(m.id, { pinned: !m.pinned })}>
          <Pin size={15} fill={m.pinned ? "currentColor" : "none"} />
        </Btn>
        <Btn kind="quiet" className="!px-2" aria-label={`Edit: ${m.text}`} onClick={() => setEdit(true)}>
          <Pencil size={15} />
        </Btn>
        <Btn kind="danger" className="!px-2" aria-label={`Forget: ${m.text}`} onClick={() => removeMemory(m.id)}>
          <Trash2 size={15} />
        </Btn>
      </div>
    </div>
  );
}

const W = 900;
function Graph({ list, picked, onPick }: { list: MemoryFact[]; picked: string | null; onPick: (id: string) => void }) {
  const H = Math.min(560, 220 + list.length * 24); // a few memories don't need a tall map
  const { links, pos } = useMemo(() => {
    const l = memoryLinks(list);
    return { links: l, pos: layoutGraph(list, l, W - 160, H - 60) };
  }, [list, H]);
  const near = new Set(links.filter((l) => l.a === picked || l.b === picked).flatMap((l) => [l.a, l.b]));
  return (
    <div className="panel mt-3 overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full min-w-[640px]" role="group" aria-label="Memories linked by the words they share">
        <g transform="translate(80 24)">
          {links.map((l) => {
            const a = pos.get(l.a)!,
              b = pos.get(l.b)!;
            const hot = l.a === picked || l.b === picked;
            return (
              <g key={l.a + l.b}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={hot ? "var(--glow)" : "var(--ink-faint)"} strokeOpacity={hot ? 0.9 : 0.35} strokeWidth={hot ? 2 : 1} />
                {hot && (
                  <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 5} textAnchor="middle" fontSize="13" fill="var(--glow)" stroke="var(--panel)" strokeWidth="4" paintOrder="stroke">
                    {l.why}
                  </text>
                )}
              </g>
            );
          })}
          {list.map((m) => {
            const p = pos.get(m.id)!;
            const on = m.id === picked;
            const label = m.text.replace(/^User('s)?\s+(is|has|prefers|likes)?\s*/i, "");
            return (
              <g
                key={m.id}
                tabIndex={0}
                role="button"
                aria-label={m.text}
                aria-pressed={on}
                onClick={() => onPick(m.id)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onPick(m.id))}
                className="cursor-pointer"
                opacity={picked && !on && !near.has(m.id) ? 0.45 : 1}
              >
                <circle cx={p.x} cy={p.y} r={22} fill="transparent" />
                <circle cx={p.x} cy={p.y} r={on ? 11 : m.pinned ? 9 : 7} fill={inkOf(kindInfo(m).color)} stroke={on ? "var(--ink)" : "none"} strokeWidth={2} />
                <text x={p.x} y={p.y + 25} textAnchor="middle" fontSize="13" fill="var(--ink-dim)" stroke="var(--panel)" strokeWidth="4" paintOrder="stroke">
                  {label.length > 24 ? `${label.slice(0, 23)}…` : label}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line px-4 py-2.5 text-xs text-ink-dim">
        {KINDS.map((k) => (
          <span key={k.id} className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: inkOf(k.color) }} /> {k.label}
          </span>
        ))}
        <span className="text-ink-faint">Lines join memories that share a word.</span>
      </div>
    </div>
  );
}
