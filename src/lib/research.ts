"use client";

import { uid } from "./store";
import { getItem, labCall, useLab, type Research } from "./lab";
import { usable, type Claim } from "./evidence";
import { getHead } from "./models";

/*
 * Runs a research project one short step at a time. Everything needed to continue is in the saved
 * record, so pausing, closing the tab or an error loses at most the step in progress.
 */
const running = new Map<string, AbortController>();
export const researchRunning = (id: string) => running.has(id);

const patch = (id: string, p: Partial<Research> | ((r: Research) => Partial<Research>)) => useLab.getState().patch<Research>(id, p);
const spent = (id: string) => patch(id, (r) => ({ calls: r.calls + 1 }));

export function newResearch(question: string): string {
  const id = uid();
  const t = Date.now();
  useLab.getState().put({ kind: "research", id, title: question.trim().slice(0, 1000), status: "planning", questions: [], claims: [], calls: 0, createdAt: t, updatedAt: t });
  return id;
}

export async function planResearch(id: string, signal?: AbortSignal) {
  const r = getItem("research", id);
  if (!r) return;
  patch(id, { status: "planning", error: undefined });
  try {
    const { data } = await labCall<{ questions: string[] }>("planResearch", { question: r.title }, signal);
    spent(id);
    patch(id, { status: "review", questions: data.questions.map((text) => ({ text, status: "todo" })) });
  } catch (e) {
    patch(id, { status: "error", error: e instanceof Error ? e.message : "Planning failed" });
  }
}

export function pauseResearch(id: string) {
  running.get(id)?.abort();
}

/** Forget the evidence but keep the questions, so a finished report can be checked again later. */
export function checkAgain(id: string) {
  patch(id, (r) => ({
    before: { at: r.updatedAt, claims: r.claims },
    claims: [],
    report: undefined,
    questions: r.questions.map((q) => ({ text: q.text, status: "todo" })),
  }));
  return runResearch(id);
}

/** Continue from wherever the record says it stopped. Returns true when the report is finished. */
export async function runResearch(id: string, outer?: AbortSignal): Promise<boolean> {
  if (running.has(id)) return false;
  const ctrl = new AbortController();
  running.set(id, ctrl);
  const stop = () => ctrl.abort();
  outer?.addEventListener("abort", stop, { once: true });
  const read = () => getItem("research", id);
  patch(id, { status: "running", error: undefined });
  try {
    // 1. Gather, one question at a time, alternating the two heads that can browse.
    const n = read()?.questions.length ?? 0;
    for (let q = 0; q < n; q++) {
      const r = read();
      if (!r) return false;
      if (r.questions[q].status === "done") continue;
      const mark = (status: "done" | "error", error?: string) => patch(id, (x) => ({ questions: x.questions.map((y, i) => (i === q ? { ...y, status, error } : y)) }));
      try {
        const { data } = await labCall<{ claims: Omit<Claim, "id" | "q">[] }>("gather", { question: r.title, sub: r.questions[q].text, head: q % 2 ? "leviathan" : "sprite" }, ctrl.signal);
        spent(id);
        patch(id, (x) => ({
          claims: [...x.claims, ...data.claims.filter((c) => !x.claims.some((y) => y.quote === c.quote && y.url === c.url)).map((c) => ({ ...c, id: uid(), q }))],
        }));
        mark("done", data.claims.length ? undefined : "Nothing reliable found.");
      } catch (e) {
        if (ctrl.signal.aborted) throw e;
        mark("error", e instanceof Error ? e.message : "This search failed");
      }
    }

    // 2. A different model family judges each claim against its quote alone.
    for (;;) {
      const todo = (read()?.claims ?? []).filter((c) => !c.verdict);
      if (!todo.length) break;
      const absent = todo.filter((c) => c.seen === "missing");
      if (absent.length) {
        patch(id, (x) => ({
          claims: x.claims.map((c) => (absent.some((a) => a.id === c.id) ? { ...c, verdict: "not_found" as const, why: "The quote isn't in the page text Hydra received." } : c)),
        }));
        continue;
      }
      const batch = todo.slice(0, 8);
      const res = await labCall<{ verdicts: Pick<Claim, "verdict" | "why">[] }>("check", { claims: batch.map((c) => ({ text: c.text, quote: c.quote })) }, ctrl.signal);
      spent(id);
      patch(id, (x) => ({
        claims: x.claims.map((c) => {
          const i = batch.findIndex((b) => b.id === c.id);
          return i < 0 ? c : { ...c, ...res.data.verdicts[i], checkedBy: res.head };
        }),
      }));
    }
    await writeReport(id, ctrl.signal);
    patch(id, { status: "done" });
    return true;
  } catch (e) {
    patch(id, ctrl.signal.aborted ? { status: "paused" } : { status: "error", error: e instanceof Error ? e.message : "The run stopped" });
    return false;
  } finally {
    running.delete(id);
    outer?.removeEventListener("abort", stop);
  }
}

async function writeReport(id: string, signal?: AbortSignal) {
  const r = getItem("research", id);
  if (!r) return;
  // Numbers match the claim table, so [3] in the report is row 3.
  const claims = r.claims.map((c, i) => ({ ...c, n: i + 1 })).filter(usable);
  if (!claims.length) {
    const failed = r.questions.find((q) => q.status === "error");
    throw new Error(failed ? `No report yet: the searches didn't finish. ${failed.error ?? ""}`.trim() : "Hydra found no claims that hold up, so it didn't write a report. Try rewording the questions.");
  }
  const { data, head } = await labCall<{ report: string }>("report", { question: r.title, claims: claims.map(({ n, text, verdict, date, title }) => ({ n, text, verdict, date, title })) }, signal);
  spent(id);
  patch(id, { report: data.report, writtenBy: head });
}

/** Write the report again, e.g. after the reader rejected a claim. */
export async function rewriteReport(id: string) {
  patch(id, { status: "running", error: undefined });
  try {
    await writeReport(id);
    patch(id, { status: "done" });
  } catch (e) {
    patch(id, { status: "error", error: e instanceof Error ? e.message : "Couldn't rewrite it" });
  }
}

export const VERDICT_LABEL = { supported: "Supported", partly: "Partly", contradicted: "Contradicted", not_found: "Not found" } as const;

export function researchMarkdown(r: Research): string {
  const rows = r.claims.map((c, i) => {
    const seen = c.seen === "found" ? "quote found on the page" : c.seen === "missing" ? "quote not found on the page" : "quote not compared with the page";
    return `${i + 1}. **${c.flagged ? "Rejected by reader" : c.verdict ? VERDICT_LABEL[c.verdict] : "Not checked"}** ${c.text}\n   > ${c.quote.replace(/\s+/g, " ")}\n\n   [${(c.title || c.url).replace(/[[\]]/g, "")}](${c.url})${c.date ? ` · ${c.date}` : ""} · ${seen}`;
  });
  return `# ${r.title}\n\n${r.report ?? "_No report yet._"}\n\n## Claims and evidence\n\n${rows.join("\n\n")}\n\n---\n_Made with Hydra on ${new Date(r.updatedAt).toLocaleDateString()}. Claims were gathered from the web by AI and checked by ${[...new Set(r.claims.map((c) => c.checkedBy).filter(Boolean))].map((h) => getHead(h!).name).join(", ") || "no one"} against each quote. AI makes mistakes: open the sources before relying on this._\n`;
}

