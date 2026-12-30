"use client";

import { uid, useHydra } from "./store";
import { createDoc, getItem, labCall, useLab, type Mission, type Step, type ToolId } from "./lab";
import { newResearch, planResearch, researchMarkdown, runResearch } from "./research";
import { relevantMemories } from "./memoryGraph";
import { runPython } from "./code";
import { createDeck, useStudy } from "./study";

/*
 * The Autonomous Workspace. The browser drives an approved plan one step at a time and saves after
 * each. Tools can read and write inside Hydra only; code never runs without a separate yes.
 */
export const TOOLS: Record<ToolId, { label: string; does: string; calls: number }> = {
  search: { label: "Search the web", does: "Looks one thing up and notes the sources", calls: 1 },
  research: { label: "Research Lab", does: "A checked report with quotes", calls: 8 },
  write: { label: "Write", does: "Writes a document into Canvas", calls: 1 },
  python: { label: "Run Python", does: "Writes a script, then asks before running it in your browser", calls: 1 },
  study: { label: "Study pack", does: "Makes flashcards, a quiz and a mind map", calls: 4 },
  recall: { label: "Read memory", does: "Reads what Hydra remembers about you", calls: 0 },
};
export const estimate = (steps: Pick<Step, "tool" | "status">[]) => steps.filter((s) => s.status !== "done" && s.status !== "skipped").reduce((n, s) => n + TOOLS[s.tool].calls, 0);

const running = new Map<string, AbortController>();
export const missionRunning = (id: string) => running.has(id);

const patch = (id: string, p: Partial<Mission> | ((m: Mission) => Partial<Mission>)) => useLab.getState().patch<Mission>(id, p);
const patchStep = (id: string, stepId: string, p: Partial<Step>) => patch(id, (m) => ({ steps: m.steps.map((s) => (s.id === stepId ? { ...s, ...p } : s)) }));
const log = (id: string, text: string) => patch(id, (m) => ({ log: [...m.log, { at: Date.now(), text }].slice(-80) }));

export const newStep = (tool: ToolId = "write"): Step => ({ id: uid(), title: "", tool, input: "", head: "auto", status: "todo" });

export async function planMission(goal: string, existing?: string): Promise<string> {
  const id = existing ?? uid();
  const t = Date.now();
  useLab.getState().put({ kind: "mission", id, title: goal.trim().slice(0, 80), goal: goal.trim(), status: "planning", steps: [], budget: 0, calls: 0, log: [], createdAt: t, updatedAt: t });
  useLab.setState({ activeMission: id });
  try {
    const { data } = await labCall<{ title: string; note: string; steps: { title: string; tool: ToolId; input: string }[] }>("planMission", { goal });
    const steps = data.steps.map((s) => ({ ...newStep(s.tool), title: s.title, input: s.input }));
    patch(id, (m) => ({ status: "review", title: data.title || m.title, note: data.note, steps, calls: 1, budget: estimate(steps) + 3 }));
    log(id, `Planned ${steps.length} steps. Waiting for your approval.`);
  } catch (e) {
    patch(id, { status: "error", error: e instanceof Error ? e.message : "Planning failed" });
  }
  return id;
}

export function pauseMission(id: string) {
  const c = running.get(id);
  if (c) c.abort();
  else patch(id, (m) => (m.status === "waiting" ? { status: "paused" } : {}));
}

const context = (m: Mission, before: string) => {
  const done = m.steps.slice(0, m.steps.findIndex((s) => s.id === before)).filter((s) => s.output && s.status === "done");
  const each = Math.floor(12_000 / Math.max(1, done.length));
  return done.map((s) => `## ${s.title}\n${s.output!.slice(0, each)}`).join("\n\n");
};

/** Run approved steps until done, paused, over budget, or something needs the user. */
export async function runMission(id: string) {
  if (running.has(id)) return;
  const ctrl = new AbortController();
  running.set(id, ctrl);
  const read = () => getItem("mission", id);
  patch(id, { status: "running", error: undefined });
  try {
    for (;;) {
      const m = read();
      if (!m) return;
      const step = m.steps.find((s) => s.status !== "done" && s.status !== "skipped");
      if (!step) {
        patch(id, { status: "done" });
        log(id, `Finished with ${read()!.calls} AI calls.`);
        return;
      }
      ctrl.signal.throwIfAborted();
      if (step.code && step.tool === "python") {
        patchStep(id, step.id, { status: "waiting" });
        patch(id, { status: "waiting" });
        return; // approveCode or skipStep continues
      }
      const need = TOOLS[step.tool].calls;
      if (m.calls + need > m.budget) {
        patch(id, { status: "paused", error: `The next step needs about ${need} more AI calls, which would pass your limit of ${m.budget}. Raise the limit to continue.` });
        log(id, "Paused at the call limit.");
        return;
      }
      patchStep(id, step.id, { status: "running", error: undefined });
      log(id, `Started: ${step.title}`);
      const spend = (n: number) => patch(id, (x) => ({ calls: x.calls + n }));
      try {
        const done = await runStep(m, step, ctrl.signal, spend);
        patchStep(id, step.id, done);
        if (done.status === "done") log(id, `Done: ${step.title}`);
      } catch (e) {
        if (ctrl.signal.aborted) throw e;
        const msg = e instanceof Error ? e.message : "This step failed";
        patchStep(id, step.id, { status: "error", error: msg });
        patch(id, { status: "error", error: `"${step.title}" didn't work. Retry it, edit it or skip it.` });
        log(id, `Failed: ${step.title}. ${msg}`);
        return;
      }
    }
  } catch {
    patch(id, (m) => ({ status: "paused", steps: m.steps.map((s) => (s.status === "running" ? { ...s, status: "todo" as const } : s)) }));
    log(id, "Paused.");
  } finally {
    running.delete(id);
  }
}

async function runStep(m: Mission, step: Step, signal: AbortSignal, spend: (n: number) => void): Promise<Partial<Step>> {
  const head = step.head === "auto" ? undefined : step.head;
  const ctx = context(m, step.id);
  switch (step.tool) {
    case "recall": {
      const s = useHydra.getState().settings;
      const found = s.memoryOn === false ? [] : relevantMemories(s.memories ?? [], `${m.goal} ${step.input}`, s.space);
      return { status: "done", output: found.length ? found.map((f) => `- ${f.text}`).join("\n") : s.memoryOn === false ? "Memory is switched off, so nothing was read." : "Hydra doesn't remember anything relevant yet." };
    }
    case "search":
    case "write": {
      const { data, head: used } = await labCall<{ text: string }>(step.tool, { goal: m.goal, input: step.input, context: ctx, head }, signal);
      spend(1);
      return { status: "done", output: data.text, usedHead: used, ...(step.tool === "write" ? { ref: { kind: "doc" as const, id: createDoc(data.text) } } : {}) };
    }
    case "python": {
      const { data, head: used } = await labCall<{ code: string; explain: string }>("python", { goal: m.goal, input: step.input, context: ctx, head }, signal);
      spend(1);
      return { status: "waiting", code: data.code, output: data.explain, usedHead: used };
    }
    case "research": {
      const rid = step.ref?.id && getItem("research", step.ref.id) ? step.ref.id : newResearch(step.input);
      patchStep(m.id, step.id, { ref: { kind: "research", id: rid } });
      const before = getItem("research", rid)!.calls;
      try {
        if (!getItem("research", rid)!.questions.length) await planResearch(rid, signal);
        signal.throwIfAborted();
        // The user approved this step, so its sub-questions (at most four) go ahead.
        useLab.getState().patch<import("./lab").Research>(rid, (r) => ({ questions: r.questions.slice(0, 4) }));
        const ok = getItem("research", rid)!.questions.length > 0 && (await runResearch(rid, signal));
        signal.throwIfAborted();
        if (!ok) throw new Error(getItem("research", rid)?.error ?? "The research didn't finish");
      } finally {
        spend((getItem("research", rid)?.calls ?? before) - before);
      }
      return { status: "done", output: researchMarkdown(getItem("research", rid)!) };
    }
    case "study": {
      const text = `${step.input}\n\n${ctx}`.trim();
      const deckId = await createDeck({ kind: ctx ? "text" : "topic", name: m.title, text, lang: useHydra.getState().settings.lang, difficulty: "medium", count: 10 }, () => {});
      spend(4);
      const d = useStudy.getState().decks.find((x) => x.id === deckId);
      const parts = d ? Object.entries(d.status).filter(([, v]) => v === "done").map(([k]) => k) : [];
      if (!parts.length) throw new Error("The study pack couldn't be made");
      return { status: "done", output: `Study pack ready: ${parts.join(", ")}.`, ref: { kind: "deck", id: deckId } };
    }
  }
}

/** The user read the script and said yes. */
export async function approveCode(id: string, stepId: string) {
  const step = getItem("mission", id)?.steps.find((s) => s.id === stepId);
  if (!step?.code || running.has(id)) return;
  const ctrl = new AbortController();
  running.set(id, ctrl);
  patch(id, { status: "running" });
  patchStep(id, stepId, { status: "running" });
  log(id, `You approved the script for: ${step.title}`);
  const out: string[] = [];
  let failed = false;
  await new Promise<void>((finish) => {
    const stop = runPython(step.code!, (type, text) => {
      if (type === "out" || type === "err") out.push(text);
      if (type === "done") {
        failed = text === "failed";
        finish();
      }
    });
    ctrl.signal.addEventListener("abort", stop, { once: true });
  });
  running.delete(id);
  const output = out.join("\n").slice(0, 6000) || "(the script printed nothing)";
  if (ctrl.signal.aborted) {
    patchStep(id, stepId, { status: "waiting" });
    patch(id, { status: "paused" });
    return;
  }
  if (failed) {
    // Drop the script so a retry writes a fresh one.
    patchStep(id, stepId, { status: "error", error: output, code: undefined });
    patch(id, { status: "error", error: `The script for "${step.title}" hit an error. Retry it, edit it or skip it.` });
    return;
  }
  patchStep(id, stepId, { status: "done", output: `${step.output ?? ""}\n\n\`\`\`\n${output}\n\`\`\``.trim() });
  log(id, `Done: ${step.title}`);
  return runMission(id);
}

export function skipStep(id: string, stepId: string) {
  patchStep(id, stepId, { status: "skipped", error: undefined });
  log(id, "You skipped a step.");
  return runMission(id);
}
export function retryStep(id: string, stepId: string) {
  patchStep(id, stepId, { status: "todo", error: undefined, code: undefined });
  return runMission(id);
}
export const setSteps = (id: string, steps: Step[]) => patch(id, { steps, budget: estimate(steps) + 3 });
export const setBudget = (id: string, budget: number) => patch(id, { budget, error: undefined });
