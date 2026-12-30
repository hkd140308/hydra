"use client";

import { useState } from "react";
import { Btn, Grow, Problem } from "../lab/bits";
import { daysUntil, examPlan } from "@/lib/exam";
import { teachBack, useStudy, type Deck } from "@/lib/study";
import { today } from "@/lib/store";

export function ExamPlan({ deck }: { deck: Deck }) {
  const now = today();
  const left = deck.examOn ? daysUntil(deck.examOn, now) : null;
  const plan = deck.examOn ? examPlan(deck, deck.examOn, now) : [];
  return (
    <div className="mx-auto max-w-2xl">
      <label className="flex flex-wrap items-center gap-3 text-[15px] text-ink">
        My exam is on
        <input type="date" min={now} value={deck.examOn ?? ""} onChange={(e) => useStudy.getState().patch(deck.id, { examOn: e.target.value || undefined })} className="field !w-auto" />
      </label>
      {left === null ? (
        <p className="mt-6 text-[15px] leading-relaxed text-ink-dim">Pick the date and Hydra spreads what&apos;s left of this pack over the days you have. It uses your flashcards, quiz score and teach-back results, and makes no AI calls.</p>
      ) : left < 0 ? (
        <p className="mt-6 text-[15px] text-ink-dim">That date has passed. Hope it went well. Pick a new one to plan again.</p>
      ) : (
        <>
          <p className="mt-6 font-display text-2xl font-semibold text-ink">{left === 0 ? "It's today. Good luck." : left === 1 ? "1 day to go" : `${left} days to go`}</p>
          <ol className="mt-4 divide-y divide-line border-y border-line">
            {plan.map((d) => (
              <li key={d.day} className="flex gap-4 py-3">
                <span className="w-24 shrink-0 text-sm font-semibold text-ink">{d.day === now ? "Today" : new Date(`${d.day}T12:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}</span>
                <ul className="space-y-1 text-sm text-ink-dim">
                  {d.tasks.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-sm text-ink-faint">The plan updates itself as you learn cards and retake the quiz.{left > 14 ? " Only the next 14 days are shown." : ""}</p>
        </>
      )}
    </div>
  );
}

export function TeachBackView({ deck }: { deck: Deck }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const last = deck.teach?.at(-1);
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await teachBack(deck.id, text);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Hydra couldn't mark that");
    } finally {
      setBusy(false);
    }
  };
  const Points = ({ title, list }: { title: string; list: string[] }) =>
    list.length ? (
      <div>
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink-dim">
          {list.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </div>
    ) : null;
  return (
    <div className="mx-auto max-w-2xl">
      <p className="text-[15px] leading-relaxed text-ink-dim">Explain {deck.title} from memory, as if to a friend. Hydra compares it with this pack and shows what you missed.</p>
      <Grow value={text} onChange={setText} maxLength={6000} aria-label="Your explanation" placeholder="Start explaining…" className="mt-4 min-h-[160px]" />
      <div className="mt-3 flex items-center gap-3">
        <Btn kind="main" onClick={() => void go()} busy={busy} disabled={text.trim().length < 20}>
          {busy ? "Marking…" : "Check my explanation"}
        </Btn>
        <span className="text-sm text-ink-faint">Uses 1 AI call</span>
      </div>
      {error && (
        <div className="mt-4">
          <Problem>{error}</Problem>
        </div>
      )}
      {last && !busy && (
        <section className="panel mt-6 space-y-4 p-5" aria-live="polite">
          <p className="font-display text-2xl font-semibold text-ink">
            You covered about {last.score}%
            {deck.teach!.length > 1 && <span className="ml-2 text-sm font-normal text-ink-faint">last time {deck.teach!.at(-2)!.score}%</span>}
          </p>
          <Points title="You left out" list={last.missed} />
          {last.wrong.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-ink">Not quite right</h3>
              <ul className="mt-1 space-y-2 text-sm leading-relaxed text-ink-dim">
                {last.wrong.map((w) => (
                  <li key={w.said}>
                    You said: {w.said}
                    <span className="block text-ink">Actually: {w.actually}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Points title="You explained well" list={last.got} />
          {last.next && <p className="border-t border-line pt-3 text-sm text-ink">{last.next}</p>}
        </section>
      )}
    </div>
  );
}
