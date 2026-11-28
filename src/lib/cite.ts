import type { ToolStep } from "./store";

export interface Source {
  n: number;
  url: string;
  title: string;
  host: string;
}

const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
};

/**
 * gpt-oss cites web pages with markers like 【1†L6-L12】, where 1 is the index of the
 * web step it read. Turn those into numbered links and collect the list of sources.
 */
export function withCitations(content: string, tools: ToolStep[] | undefined): { text: string; sources: Source[] } {
  const steps = tools ?? [];
  const byIndex = new Map<number, ToolStep>();
  // Prefer the page that was opened; fall back to the search's top result.
  for (const s of steps) {
    const cur = byIndex.get(s.index);
    if (!cur || (cur.kind === "search" && s.kind !== "search")) byIndex.set(s.index, s);
  }
  const sources: Source[] = [];
  const numberOf = new Map<string, number>();
  const cite = (url: string, title: string) => {
    let n = numberOf.get(url);
    if (!n) {
      n = sources.length + 1;
      numberOf.set(url, n);
      sources.push({ n, url, title: title || host(url), host: host(url) });
    }
    return n;
  };

  let text = content.replace(/【(\d+)†[^】]*】/g, (_, idx: string) => {
    const step = byIndex.get(Number(idx));
    const r = step?.results[0];
    if (!r) return "";
    const n = cite(r.url, r.title);
    return ` [${n}](${r.url} "cite")`;
  });
  // Collapse repeated identical citations like [1][1]
  text = text.replace(/( \[(\d+)\]\([^)]*"cite"\))(?:\s*\[\2\]\([^)]*"cite"\))+/g, "$1");

  // Pages that were opened but never cited still count as sources.
  for (const s of steps) if (s.kind === "open" && s.results[0]) cite(s.results[0].url, s.results[0].title);
  return { text, sources };
}

export const favicon = (u: string) => `https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(host(u))}`;
