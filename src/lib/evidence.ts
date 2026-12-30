// Pure rules behind the Research Lab's honesty: does a quote really appear in what Hydra read,
// and does every sentence of a report point at a claim? No network or browser code, so it is testable.

export type Verdict = "supported" | "partly" | "contradicted" | "not_found";
/** found = the quote is in the page text Hydra received; missing = that text came back without it;
 *  unknown = the search service returned no page text to compare with. */
export type Seen = "found" | "missing" | "unknown";

export interface Claim {
  id: string;
  /** index of the sub-question it answers */
  q: number;
  text: string;
  quote: string;
  url: string;
  title: string;
  date?: string;
  seen: Seen;
  verdict?: Verdict;
  why?: string;
  /** head that judged the claim against its quote */
  checkedBy?: string;
  /** the reader said the source doesn't support this */
  flagged?: boolean;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Enough page text to say a quote is absent, rather than just outside a short snippet. */
const ENOUGH = 600;

export function quoteSeen(quote: string, pageText: string): Seen {
  const page = ` ${norm(pageText)} `;
  const parts = quote
    .split(/…|\.{3}|\[[^\]]*\]/)
    .map(norm)
    .filter((p) => p.length >= 12);
  if (!parts.length) return "unknown";
  if (parts.every((p) => page.includes(` ${p} `))) return "found";
  return page.length >= ENOUGH ? "missing" : "unknown";
}

export const usable = (c: Claim) => !c.flagged && (c.verdict === "supported" || c.verdict === "partly");

/** Sentences of a report that state something without pointing at a claim, and citations to nothing. */
export function auditReport(report: string, claimCount: number): { uncited: string[]; badRefs: number[] } {
  const badRefs = [...new Set([...report.matchAll(/\[(\d{1,3})\]/g)].map((m) => Number(m[1])).filter((n) => n < 1 || n > claimCount))];
  const uncited: string[] = [];
  for (const raw of report.split("\n")) {
    const line = raw.replace(/^\s*(?:[-*]|\d+\.)\s+/, "").trim();
    if (!line || /^#{1,6}\s|^\||^>/.test(line)) continue;
    // Keep a trailing citation with the sentence it follows.
    for (const s of line.match(/[^.!?।]+(?:[.!?।]+(?:\s*\[\d{1,3}\])*|$)/g) ?? []) {
      if (norm(s).split(" ").length >= 7 && !/\[\d{1,3}\]/.test(s)) uncited.push(s.trim());
    }
  }
  return { uncited, badRefs };
}

/** Turn [3] into a link the page can intercept to show that claim's quote. Unknown numbers are dropped. */
export const linkClaims = (report: string, claimCount: number) =>
  report.replace(/\s?\[(\d{1,3})\](?!\()/g, (_, n: string) => (Number(n) >= 1 && Number(n) <= claimCount ? ` [${n}](#claim-${n} "claim")` : ""));

export interface ClaimDiff {
  added: Claim[];
  gone: Claim[];
}
const words = (s: string) => new Set(norm(s).split(" ").filter((w) => w.length > 3 || /\d/.test(w)));
const alike = (a: string, b: string) => {
  const x = words(a),
    y = words(b);
  const numbers = (s: Set<string>) => [...s].filter((w) => /\d/.test(w)).sort().join();
  if (numbers(x) !== numbers(y)) return false; // "12%" and "15%" are different findings
  const both = [...x].filter((w) => y.has(w)).length;
  return both / Math.max(1, Math.min(x.size, y.size)) >= 0.6;
};
/** What changed when a living report was checked again. */
export function diffClaims(before: Claim[], after: Claim[]): ClaimDiff {
  return {
    added: after.filter((c) => !before.some((b) => alike(b.text, c.text))),
    gone: before.filter((c) => !after.some((a) => alike(a.text, c.text))),
  };
}
