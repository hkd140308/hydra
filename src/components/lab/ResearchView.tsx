"use client";

import { useState } from "react";
import { ArrowLeft, BookOpenText, Check, Download, ExternalLink, FileText, Flag, Loader2, Pause, Play, Plus, RefreshCw, Trash2, X } from "lucide-react";
import clsx from "clsx";
import Markdown from "../Markdown";
import { ago, Btn, Grow, headName, Page, PageTitle, Problem, Starter, StatusTag } from "./bits";
import { auditReport, diffClaims, linkClaims, type Claim } from "@/lib/evidence";
import { createDoc, download, fileName, removeWithUndo, useCanvas, useLab, type Research } from "@/lib/lab";
import { checkAgain, newResearch, pauseResearch, planResearch, researchMarkdown, rewriteReport, runResearch, VERDICT_LABEL } from "@/lib/research";
import { createDeck, useStudyStep } from "@/lib/study";
import { useHydra } from "@/lib/store";
import { useView } from "@/lib/view";
import { toast } from "@/lib/toast";

const patch = (id: string, p: Partial<Research> | ((r: Research) => Partial<Research>)) => useLab.getState().patch<Research>(id, p);
const open = (id: string | null) => useLab.setState({ activeResearch: id });

export default function ResearchView() {
  const items = useLab((s) => s.items);
  const activeId = useLab((s) => s.activeResearch);
  const list = items.filter((i): i is Research => i.kind === "research");
  const active = list.find((r) => r.id === activeId);
  if (active) return <Project key={active.id} r={active} />;
  return (
    <Page>
      <PageTitle title="Research Lab">Ask a question that deserves evidence. Every claim comes with the quote behind it, and a second AI checks whether the quote really says so.</PageTitle>
      <Starter
        label="Research question"
        placeholder="What do you want to find out?"
        button="Plan the research"
        examples={["Does practice testing beat rereading for exams?", "Are heat pumps cheaper to run than gas boilers in 2026?", "What are the strongest arguments against a four-day week?"]}
        onStart={(q) => {
          const id = newResearch(q);
          open(id);
          void planResearch(id);
        }}
      />
      {list.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-2 text-sm font-semibold text-ink">Your research</h2>
          <ul className="divide-y divide-line border-y border-line">
            {list.map((r) => (
              <li key={r.id} className="flex items-center">
                <button onClick={() => open(r.id)} className="flex min-w-0 flex-1 items-center gap-4 rounded-lg px-1 py-3 text-left hover:bg-white/5">
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-[15px] text-ink">{r.title}</span>
                    <span className="mt-0.5 block text-xs text-ink-faint">
                      {r.claims.length ? `${r.claims.length} claims, ` : ""}
                      {ago(r.updatedAt)}
                    </span>
                  </span>
                  <StatusTag status={r.status} />
                </button>
                <Btn kind="danger" aria-label={`Delete ${r.title}`} onClick={() => removeWithUndo(r, toast)} disabled={r.status === "running" || r.status === "planning"}>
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

function Project({ r }: { r: Research }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [packBusy, setPackBusy] = useState(false);
  const busy = r.status === "running" || r.status === "planning";
  const flagged = r.claims.some((c) => c.flagged);
  const audit = r.report ? auditReport(r.report, r.claims.length) : null;

  const pick = (n: number) => {
    setPicked(n);
    document.getElementById(`claim-${n}`)?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  const makePack = async () => {
    setPackBusy(true);
    useView.getState().setView("study");
    try {
      await createDeck({ kind: "text", name: r.title, text: researchMarkdown(r), lang: useHydra.getState().settings.lang, difficulty: "medium", count: 10 }, useStudyStep.getState().set);
    } finally {
      useStudyStep.getState().set(null);
      setPackBusy(false);
    }
  };

  return (
    <Page>
      <div className="mb-5 flex items-center justify-between gap-2">
        <Btn kind="quiet" onClick={() => open(null)}>
          <ArrowLeft size={16} /> All research
        </Btn>
        <StatusTag status={r.status} />
      </div>
      <h1 className="font-display text-xl font-semibold leading-snug text-ink sm:text-2xl">{r.title}</h1>
      <p className="mt-1.5 text-sm text-ink-faint">
        {r.calls} AI {r.calls === 1 ? "call" : "calls"} used, last changed {ago(r.updatedAt)}
      </p>

      {r.error && (
        <div className="mt-4 space-y-3">
          <Problem>{r.error}</Problem>
          <Btn onClick={() => void (r.questions.length ? runResearch(r.id) : planResearch(r.id))}>
            <RefreshCw size={15} /> Try again
          </Btn>
        </div>
      )}

      {r.status === "planning" && (
        <p className="mt-6 flex items-center gap-2 text-sm text-ink-dim">
          <Loader2 size={16} className="animate-spin text-glow" /> Breaking your question into parts…
        </p>
      )}

      {r.questions.length > 0 && (r.status !== "done" || !r.report) && <Questions r={r} busy={busy} />}

      {r.status === "review" && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Btn kind="main" disabled={!r.questions.some((q) => q.text.trim())} onClick={() => (patch(r.id, (x) => ({ questions: x.questions.filter((q) => q.text.trim()) })), void runResearch(r.id))}>
            <Check size={16} /> Approve and start
          </Btn>
          <span className="text-sm text-ink-faint">Uses about {r.questions.length + 3} AI calls</span>
        </div>
      )}
      {r.status === "running" && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Btn onClick={() => pauseResearch(r.id)}>
            <Pause size={15} /> Pause
          </Btn>
          <span className="text-sm text-ink-faint">Keep Hydra open. Closing this tab pauses the run and keeps what it found.</span>
        </div>
      )}
      {r.status === "paused" && (
        <Btn kind="main" className="mt-4" onClick={() => void runResearch(r.id)}>
          <Play size={15} /> Continue
        </Btn>
      )}

      {r.report && (
        <article className="panel mt-6 p-5 sm:p-7">
          <div
            onClickCapture={(e) => {
              const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#claim-"]');
              if (!a) return;
              e.preventDefault();
              pick(Number(a.getAttribute("href")!.slice(7)));
            }}
          >
            <Markdown content={linkClaims(r.report, r.claims.length)} />
          </div>
          <div className="mt-5 border-t border-line pt-4 text-sm text-ink-dim">
            Written by {headName(r.writtenBy)} from the claims below. Tap a number to see its quote.
            {!!audit?.uncited.length && (
              <details className="mt-2">
                <summary className="tap inline-flex cursor-pointer items-center text-gold">
                  {audit.uncited.length} {audit.uncited.length === 1 ? "sentence has" : "sentences have"} no source. Treat {audit.uncited.length === 1 ? "it" : "them"} as opinion.
                </summary>
                <ul className="mt-1 space-y-1 border-l border-line pl-3">
                  {audit.uncited.map((u) => (
                    <li key={u}>{u}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        </article>
      )}

      {r.report && !busy && (
        <div className="mt-3 flex flex-wrap gap-2">
          {flagged && (
            <Btn kind="main" onClick={() => void rewriteReport(r.id)}>
              <RefreshCw size={15} /> Rewrite without rejected claims
            </Btn>
          )}
          <Btn onClick={() => useCanvas.getState().show(createDoc(researchMarkdown(r), r.title))}>
            <FileText size={15} /> Edit in Canvas
          </Btn>
          <Btn onClick={() => void makePack()} busy={packBusy}>
            <BookOpenText size={15} /> Make a study pack
          </Btn>
          <Btn onClick={() => download(fileName(r.title), researchMarkdown(r))}>
            <Download size={15} /> Download
          </Btn>
          <Btn onClick={() => void checkAgain(r.id)} title="Search again with the same questions and show what changed">
            <RefreshCw size={15} /> Check for changes
          </Btn>
        </div>
      )}

      {r.before && r.status === "done" && <Changes r={r} />}
      {r.claims.length > 0 && <Claims r={r} picked={picked} busy={busy} />}
    </Page>
  );
}

function Questions({ r, busy }: { r: Research; busy: boolean }) {
  const editing = r.status === "review";
  const set = (i: number, text: string) => patch(r.id, (x) => ({ questions: x.questions.map((q, k) => (k === i ? { ...q, text } : q)) }));
  const next = r.questions.findIndex((q) => q.status === "todo");
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-sm font-semibold text-ink">{editing ? "Hydra will look into these. Change anything you like." : "Questions"}</h2>
      <ol className="space-y-2">
        {r.questions.map((q, i) =>
          editing ? (
            <li key={i} className="flex items-start gap-1">
              <Grow value={q.text} onChange={(t) => set(i, t)} aria-label={`Question ${i + 1}`} maxLength={300} />
              <Btn kind="danger" aria-label={`Remove question ${i + 1}`} disabled={r.questions.length === 1} onClick={() => patch(r.id, (x) => ({ questions: x.questions.filter((_, k) => k !== i) }))}>
                <X size={15} />
              </Btn>
            </li>
          ) : (
            <li key={i} className="flex items-start gap-3 text-[15px]">
              <span className="mt-1 flex h-4 w-4 shrink-0 items-center justify-center">
                {q.status === "done" ? <Check size={15} className="text-glow" /> : q.status === "error" ? <X size={15} className="text-danger" /> : busy && i === next ? <Loader2 size={15} className="animate-spin text-glow" /> : <span className="h-1.5 w-1.5 rounded-full bg-ink-faint" />}
              </span>
              <span className={q.status === "todo" && i !== next ? "text-ink-faint" : "text-ink"}>
                {q.text}
                {q.error && <span className="block text-sm text-ink-faint">{q.error}</span>}
              </span>
            </li>
          ),
        )}
      </ol>
      {editing && r.questions.length < 6 && (
        <Btn kind="quiet" className="mt-2" onClick={() => patch(r.id, (x) => ({ questions: [...x.questions, { text: "", status: "todo" }] }))}>
          <Plus size={15} /> Add a question
        </Btn>
      )}
    </section>
  );
}

const TONE = { supported: "text-glow", partly: "text-gold", contradicted: "text-danger", not_found: "text-danger" } as const;
const SEEN = { found: "This quote is in the page text Hydra received.", missing: "This quote is not in the page text Hydra received.", unknown: "Hydra didn't receive the page text, so the quote itself wasn't compared. Open the source to be sure." } as const;

function ClaimRow({ c, n, on, canFlag, id }: { c: Claim; n: number; on: boolean; canFlag: boolean; id: string }) {
  return (
    <li id={`claim-${n}`} className={clsx("rounded-2xl px-3 py-4 transition-colors duration-500 sm:px-4", on && "bg-glow/10")}>
      <div className="flex gap-3">
        <span className="w-6 shrink-0 pt-0.5 text-right font-mono text-xs text-ink-faint">{n}</span>
        <div className="min-w-0 flex-1">
          <p className={clsx("text-[15px] leading-relaxed text-ink", c.flagged && "line-through opacity-60")}>{c.text}</p>
          <blockquote className="mt-2 border-l-2 border-line pl-3 text-sm leading-relaxed text-ink-dim">“{c.quote}”</blockquote>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span className={clsx("font-semibold", c.flagged ? "text-ink-faint" : c.verdict ? TONE[c.verdict] : "text-ink-faint")}>{c.flagged ? "You rejected this" : c.verdict ? VERDICT_LABEL[c.verdict] : "Not checked yet"}</span>
            <a href={c.url} target="_blank" rel="noreferrer noopener" className="tap inline-flex min-w-0 max-w-full items-center gap-1.5 text-ink-dim underline decoration-line underline-offset-4 hover:text-glow">
              <span className="truncate">{c.title || new URL(c.url).hostname}</span>
              <ExternalLink size={13} className="shrink-0" />
            </a>
            {c.date && <span className="text-ink-faint">{c.date}</span>}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-ink-faint">
            {c.why && c.seen !== "missing" && `${c.checkedBy ? `${headName(c.checkedBy)}: ` : ""}${c.why} `}
            {SEEN[c.seen]}
          </p>
          {canFlag && (
            <button onClick={() => patch(id, (r) => ({ claims: r.claims.map((x) => (x.id === c.id ? { ...x, flagged: !x.flagged } : x)) }))} className="tap mt-1 flex items-center gap-1.5 text-xs text-ink-faint hover:text-ink">
              <Flag size={12} /> {c.flagged ? "Undo" : "The source doesn't support this"}
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

function Claims({ r, picked, busy }: { r: Research; picked: number | null; busy: boolean }) {
  const held = r.claims.filter((c) => !c.flagged && c.verdict === "supported").length;
  return (
    <section className="mt-10">
      <h2 className="font-display text-lg font-semibold text-ink">Claims and evidence</h2>
      <p className="mt-1 text-sm text-ink-dim">
        {held} of {r.claims.length} fully supported by their quote. Weak ones stay visible so you can judge.
      </p>
      <ol className="mt-3 divide-y divide-line">
        {r.claims.map((c, i) => (
          <ClaimRow key={c.id} c={c} n={i + 1} on={picked === i + 1} canFlag={!busy} id={r.id} />
        ))}
      </ol>
    </section>
  );
}

function Changes({ r }: { r: Research }) {
  const d = diffClaims(r.before!.claims, r.claims);
  const Side = ({ title, list }: { title: string; list: Claim[] }) =>
    list.length ? (
      <div>
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-ink-dim">
          {list.map((c) => (
            <li key={c.id}>{c.text}</li>
          ))}
        </ul>
      </div>
    ) : null;
  return (
    <section className="panel mt-6 space-y-4 p-5">
      <h2 className="font-display text-base font-semibold text-ink">Since {ago(r.before!.at)}</h2>
      {!d.added.length && !d.gone.length && <p className="text-sm text-ink-dim">Hydra found the same claims as before.</p>}
      <Side title="New this time" list={d.added} />
      <Side title="Not found this time" list={d.gone} />
      {!!d.gone.length && <p className="text-xs text-ink-faint">Not found doesn&apos;t mean untrue: the search may have landed on different pages.</p>}
    </section>
  );
}
