// Pure: turn an exam date and a study pack's results into a day-by-day plan.
import type { Deck } from "./study";

export interface ExamDay {
  /** YYYY-MM-DD */
  day: string;
  tasks: string[];
}

const parse = (d: string) => {
  const [y, m, day] = d.split("-").map(Number);
  return Date.UTC(y, m - 1, day);
};
const fmt = (t: number) => new Date(t).toISOString().slice(0, 10);

export const daysUntil = (exam: string, today: string) => Math.round((parse(exam) - parse(today)) / 86_400_000);

type Input = Pick<Deck, "cards" | "known" | "bestScore" | "questions" | "teach">;

/** At most 14 days are listed; the last day before the exam is always light. */
export function examPlan(deck: Input, exam: string, today: string): ExamDay[] {
  const left = daysUntil(exam, today);
  if (left < 0) return [];
  if (left === 0) return [{ day: today, tasks: ["Read the summary once", "Look over the key terms, then stop"] }];
  const total = deck.cards?.length ?? 0;
  const unknown = Math.max(0, total - (deck.known?.length ?? 0));
  const n = Math.min(left, 14);
  const perDay = Math.ceil(unknown / Math.max(1, n - 1));
  const missed = deck.teach?.at(-1)?.missed ?? [];
  const out: ExamDay[] = [];
  let cardsLeft = unknown;
  for (let i = 0; i < n; i++) {
    const tasks: string[] = [];
    if (i === n - 1) tasks.push("Read the summary and key terms", "Take the quiz once more, then rest");
    else {
      if (i === 0) tasks.push("Read the summary");
      if (cardsLeft > 0) {
        const c = Math.min(perDay, cardsLeft);
        cardsLeft -= c;
        tasks.push(`Learn ${c} new flashcard${c === 1 ? "" : "s"}`);
      } else if (total) tasks.push("Review all flashcards");
      if (i % 3 === 1 && deck.questions?.length) tasks.push(deck.bestScore != null && deck.bestScore < 80 ? `Take the quiz (best so far ${deck.bestScore}%)` : "Take the quiz");
      if (i % 3 === 2) tasks.push("Teach it back in your own words");
      if (missed[i]) tasks.push(`Go over: ${missed[i]}`);
    }
    out.push({ day: fmt(parse(today) + i * 86_400_000), tasks });
  }
  return out;
}
