"use client";

import { useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Check, ExternalLink, Loader2, Pause, Play, Plus, RefreshCw, SkipForward, Trash2, X } from "lucide-react";
import clsx from "clsx";
import Markdown from "../Markdown";
import { ago, Btn, Grow, headName, Page, PageTitle, Problem, Starter, StatusTag } from "./bits";
import { removeWithUndo, useCanvas, useLab, type Mission, type Step, type ToolId } from "@/lib/lab";
import { approveCode, estimate, newStep, pauseMission, planMission, retryStep, runMission, setBudget, setSteps, skipStep, TOOLS } from "@/lib/mission";
import { HEADS } from "@/lib/models";
import { useStudy } from "@/lib/study";
import { useView } from "@/lib/view";
import { toast } from "@/lib/toast";

const open = (id: string | null) => useLab.setState({ activeMission: id });

export default function WorkspaceView() {
  const items = useLab((s) => s.items);
  const activeId = useLab((s) => s.activeMission);
  const list = items.filter((i): i is Mission => i.kind === "mission");
  const active = list.find((m) => m.id === activeId);
  if (active) return <MissionPage key={active.id} m={active} />;
  return (
    <Page>
      <PageTitle title="Workspace">Give Hydra a goal. It proposes a plan, waits for your approval, then works through it while you watch. It can&apos;t send, buy, publish or delete anything.</PageTitle>
      <Starter
        label="Goal"
        placeholder="What do you want done?"
        button="Make a plan"
        examples={["Make a 10-day revision plan for my DSA exam", "Compare three laptops under ₹70,000 and write a recommendation", "Work out how long ₹2 lakh takes to double at 7%, then explain it simply"]}
        onStart={(g) => void planMission(g)}
      />
      {list.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-2 text-sm font-semibold text-ink">Your missions</h2>
          <ul className="divide-y divide-line border-y border-line">
            {list.map((m) => (
              <li key={m.id} className="flex items-center">
                <button onClick={() => open(m.id)} className="flex min-w-0 flex-1 items-center gap-4 rounded-lg px-1 py-3 text-left hover:bg-white/5">
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-[15px] text-ink">{m.title}</span>
                    <span className="mt-0.5 block text-xs text-ink-faint">
                      {m.steps.filter((s) => s.status === "done").length} of {m.steps.length} steps done, {ago(m.updatedAt)}
                    </span>
                  </span>
                  <StatusTag status={m.status} />
                </button>
                <Btn kind="danger" aria-label={`Delete ${m.title}`} onClick={() => removeWithUndo(m, toast)} disabled={m.status === "running" || m.status === "planning"}>
                  <Trash2 size={15} />
                </Btn>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  );
}

function MissionPage({ m }: { m: Mission }) {
  const review = m.status === "review";
  const left = estimate(m.steps);
  const ready = m.steps.length > 0 && m.steps.every((s) => s.title.trim() && s.input.trim());
  return (
    <Page>
      <div className="mb-5 flex items-center justify-between gap-2">
        <Btn kind="quiet" onClick={() => open(null)}>
          <ArrowLeft size={16} /> All missions
        </Btn>
        <StatusTag status={m.status} />
      </div>
      <h1 className="font-display text-xl font-semibold leading-snug text-ink sm:text-2xl">{m.title}</h1>
      <p className="mt-1.5 whitespace-pre-wrap text-[15px] leading-relaxed text-ink-dim">{m.goal}</p>
      {m.note && <p className="mt-3 border-l-2 border-gold pl-3 text-sm leading-relaxed text-ink">{m.note}</p>}

      {m.status === "planning" && (
        <p className="mt-6 flex items-center gap-2 text-sm text-ink-dim">
          <Loader2 size={16} className="animate-spin text-glow" /> Working out a plan…
        </p>
      )}
      {m.error && (
        <div className="mt-4">
          <Problem>{m.error}</Problem>
          {!m.steps.length && (
            <Btn className="mt-3" onClick={() => void planMission(m.goal, m.id)}>
              <RefreshCw size={15} /> Plan again
            </Btn>
          )}
        </div>
      )}

      {m.steps.length > 0 && (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {review && (
              <Btn kind="main" disabled={!ready} onClick={() => void runMission(m.id)}>
                <Check size={16} /> Approve and run
              </Btn>
            )}
            {m.status === "running" && (
              <Btn onClick={() => pauseMission(m.id)}>
                <Pause size={15} /> Pause
              </Btn>
            )}
            {m.status === "paused" && (
              <Btn kind="main" disabled={m.calls >= m.budget && left > 0} onClick={() => void runMission(m.id)}>
                <Play size={15} /> Continue
              </Btn>
            )}
            {m.status !== "done" && (
              <label className="flex items-center gap-2 text-sm text-ink-dim">
                <span className="whitespace-nowrap">Stop after</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={m.budget}
                  onChange={(e) => setBudget(m.id, Math.min(60, Math.max(1, Number(e.target.value) || 1)))}
                  disabled={m.status === "running"}
                  className="field !w-20 !px-2 !py-1.5 text-center"
                />
                AI calls ({m.calls} used{left ? `, about ${left} to go` : ""})
              </label>
            )}
            {m.status === "done" && <span className="text-sm text-ink-dim">Finished with {m.calls} AI calls.</span>}
          </div>
          {m.status === "running" && <p className="mt-2 text-sm text-ink-faint">Keep Hydra open. Closing this tab pauses the mission and keeps finished steps.</p>}
          {review ? <PlanEditor m={m} /> : <Steps m={m} />}
        </>
      )}

      {m.log.length > 0 && (
        <details className="mt-10 text-sm">
          <summary className="tap inline-flex cursor-pointer items-center text-ink-dim hover:text-ink">Activity log</summary>
          <ol className="mt-2 space-y-1.5 border-l border-line pl-4 text-ink-dim">
            {m.log.map((l, i) => (
              <li key={i}>
                <time className="mr-2 font-mono text-xs text-ink-faint">{new Date(l.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</time>
                {l.text}
              </li>
            ))}
          </ol>
        </details>
      )}
    </Page>
  );
}

function PlanEditor({ m }: { m: Mission }) {
  const set = (steps: Step[]) => setSteps(m.id, steps);
  const edit = (i: number, p: Partial<Step>) => set(m.steps.map((s, k) => (k === i ? { ...s, ...p } : s)));
  const move = (i: number, d: number) => {
    const s = [...m.steps];
    [s[i], s[i + d]] = [s[i + d], s[i]];
    set(s);
  };
  return (
    <section className="mt-6">
      <h2 className="mb-3 text-sm font-semibold text-ink">The plan. Nothing runs until you approve it.</h2>
      <ol className="space-y-3">
        {m.steps.map((s, i) => (
          <li key={s.id} className="panel p-3 sm:p-4">
            <div className="flex flex-wrap items-center gap-1 sm:flex-nowrap">
              <span className="w-6 shrink-0 flex-1 font-mono text-sm text-ink-faint sm:flex-none">{i + 1}</span>
              <input value={s.title} onChange={(e) => edit(i, { title: e.target.value })} aria-label={`Step ${i + 1} title`} placeholder="What this step does" maxLength={120} className="order-last min-w-0 basis-full rounded-lg bg-transparent px-1 py-1.5 text-[16px] sm:order-none sm:flex-1 sm:basis-0 font-medium text-ink placeholder:text-ink-faint" />
              <Btn kind="quiet" className="!px-2" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp size={15} />
              </Btn>
              <Btn kind="quiet" className="!px-2" aria-label="Move down" disabled={i === m.steps.length - 1} onClick={() => move(i, 1)}>
                <ArrowDown size={15} />
              </Btn>
              <Btn kind="danger" className="!px-2" aria-label={`Remove step ${i + 1}`} onClick={() => set(m.steps.filter((_, k) => k !== i))}>
                <X size={15} />
              </Btn>
            </div>
            <Grow value={s.input} onChange={(input) => edit(i, { input })} aria-label={`Step ${i + 1} instructions`} placeholder="Exactly what to do" maxLength={800} className="mt-2" />
            <div className="mt-2 flex flex-wrap gap-2">
              <select value={s.tool} onChange={(e) => edit(i, { tool: e.target.value as ToolId })} aria-label={`Step ${i + 1} tool`} className="field !w-auto bg-abyss-1 !py-2">
                {Object.entries(TOOLS).map(([id, t]) => (
                  <option key={id} value={id}>
                    {t.label}
                  </option>
                ))}
              </select>
              {(s.tool === "write" || s.tool === "python" || s.tool === "search") && (
                <select value={s.head} onChange={(e) => edit(i, { head: e.target.value })} aria-label={`Step ${i + 1} head`} className="field !w-auto bg-abyss-1 !py-2">
                  <option value="auto">Best head for the job</option>
                  {HEADS.filter((h) => s.tool !== "search" || h.web).map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} first
                    </option>
                  ))}
                </select>
              )}
            </div>
            <p className="mt-2 text-xs text-ink-faint">{TOOLS[s.tool].does}</p>
          </li>
        ))}
      </ol>
      {m.steps.length < 8 && (
        <Btn kind="quiet" className="mt-3" onClick={() => set([...m.steps, newStep()])}>
          <Plus size={15} /> Add a step
        </Btn>
      )}
    </section>
  );
}

function openRef(ref: NonNullable<Step["ref"]>) {
  if (ref.kind === "doc") useCanvas.getState().show(ref.id);
  else if (ref.kind === "deck") {
    useStudy.getState().setActive(ref.id);
    useView.getState().setView("study");
  } else {
    useLab.setState({ activeResearch: ref.id });
    useView.getState().setView("research");
  }
}
const REF = { doc: "Open in Canvas", deck: "Open study pack", research: "Open research" } as const;

function Steps({ m }: { m: Mission }) {
  const [shut, setShut] = useState<Record<string, boolean>>({});
  const idle = m.status !== "running";
  return (
    <ol className="mt-6">
      {m.steps.map((s, i) => {
        const last = i === m.steps.length - 1;
        const showOut = s.output && s.status === "done" && !(shut[s.id] ?? !(last && m.status === "done"));
        return (
          <li key={s.id} className="relative flex gap-4 pb-6">
            {!last && <span aria-hidden className="absolute bottom-0 left-[13px] top-8 w-px bg-line" />}
            <span className={clsx("relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs", s.status === "done" ? "border-glow bg-glow text-abyss-0" : s.status === "error" ? "border-danger text-danger" : s.status === "waiting" ? "border-gold text-gold" : s.status === "running" ? "border-glow text-glow" : "border-line text-ink-faint")}>
              {s.status === "done" ? <Check size={14} strokeWidth={3} /> : s.status === "running" ? <Loader2 size={14} className="animate-spin" /> : s.status === "error" ? <X size={14} /> : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <div className={clsx("text-[15px] font-medium", s.status === "todo" || s.status === "skipped" ? "text-ink-dim" : "text-ink", s.status === "skipped" && "line-through")}>{s.title}</div>
              <div className="text-xs text-ink-faint">
                {TOOLS[s.tool].label}
                {s.usedHead && `, by ${headName(s.usedHead)}`}
                {s.status === "skipped" && ", skipped"}
              </div>

              {s.status === "waiting" && s.code && (
                <div className="mt-3">
                  <p className="text-sm text-ink">{s.output} Read the script, then decide. It runs in your browser, not on a server.</p>
                  <pre className="night-scope mt-2 max-h-80 overflow-auto rounded-2xl bg-[#020812] p-4 font-mono text-[13px] leading-relaxed text-[#d6e9ff]">{s.code}</pre>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Btn kind="main" onClick={() => void approveCode(m.id, s.id)}>
                      <Play size={15} /> Run this script
                    </Btn>
                    <Btn onClick={() => void skipStep(m.id, s.id)}>Skip it</Btn>
                  </div>
                </div>
              )}
              {s.error && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-danger">{s.error}</p>}
              {s.status === "error" && idle && (
                <div className="mt-2 space-y-2">
                  <Grow value={s.input} onChange={(input) => useLab.getState().patch<Mission>(m.id, (x) => ({ steps: x.steps.map((y) => (y.id === s.id ? { ...y, input } : y)) }))} aria-label="Change what this step should do" maxLength={800} />
                  <div className="flex flex-wrap gap-2">
                    <Btn kind="main" onClick={() => void retryStep(m.id, s.id)}>
                      <RefreshCw size={15} /> Retry
                    </Btn>
                    <Btn onClick={() => void skipStep(m.id, s.id)}>
                      <SkipForward size={15} /> Skip
                    </Btn>
                  </div>
                </div>
              )}
              {s.status === "done" && (
                <div className="mt-1 flex flex-wrap gap-x-1">
                  {s.output && (
                    <Btn kind="quiet" className="!px-2 !text-xs" onClick={() => setShut((x) => ({ ...x, [s.id]: !!showOut }))} aria-expanded={!!showOut}>
                      {showOut ? "Hide result" : "Show result"}
                    </Btn>
                  )}
                  {s.ref && (
                    <Btn kind="quiet" className="!px-2 !text-xs !text-glow" onClick={() => openRef(s.ref!)}>
                      {REF[s.ref.kind]} <ExternalLink size={13} />
                    </Btn>
                  )}
                </div>
              )}
              {showOut && (
                <div className="panel mt-2 p-4">
                  <Markdown content={s.output!} />
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
