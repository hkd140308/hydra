import type { Metadata } from "next";
import Link from "next/link";
import Markdown from "@/components/Markdown";
import HydraMark, { PersonaMark } from "@/components/HydraMark";
import { inkOf } from "@/lib/theme";
import { getPersona } from "@/lib/personas";
import { getHead } from "@/lib/models";

export const dynamic = "force-dynamic";

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://axmiacootemjwwdrdhtg.supabase.co";
const SB_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_ln-DchKINBxx_A9148WA3A_4Q7jHqAI";

interface Shared {
  id: string;
  question: string;
  answer: string;
  persona: string;
  head: string | null;
  extra: { sources?: { n: number; url: string; title: string; host: string }[]; council?: boolean };
  created_at: string;
}

async function load(id: string): Promise<Shared | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const res = await fetch(`${SB_URL}/rest/v1/rpc/get_shared_answer`, {
    method: "POST",
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ share_id: id }),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const rows = (await res.json()) as Shared[];
  const row = rows[0];
  if (!row) return null;
  // Anyone can create a share, so only keep well-formed web links.
  const raw = Array.isArray(row.extra?.sources) ? row.extra.sources : [];
  const sources = raw.filter((x) => typeof x?.url === "string" && /^https?:\/\//i.test(x.url) && URL.canParse(x.url)).slice(0, 10).map((x) => ({ ...x, host: new URL(x.url).hostname.replace(/^www\./, "") }));
  return { ...row, extra: { council: !!row.extra?.council, sources } };
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const s = await load((await params).id);
  if (!s) return { title: "Hydra" };
  const q = s.question.replace(/\s+/g, " ").slice(0, 90);
  return {
    title: `${q} · answered by Hydra`,
    robots: { index: false }, // share links are for people who were sent them
    description: s.answer.replace(/[#*_`>\[\]()]/g, "").replace(/\s+/g, " ").slice(0, 180),
    openGraph: { title: `“${q}”`, description: "Answered by Hydra. Many heads. One mind.", type: "article" },
  };
}

export default async function SharedPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await load((await params).id);
  const persona = getPersona(s?.persona ?? "hydra");
  const head = s?.head ? getHead(s.head) : null;

  return (
    <div className="h-[100dvh] overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 pb-16 pt-8 sm:px-6">
        <Link href="/" className="flex w-fit items-center gap-2.5">
          <HydraMark size={32} />
          <span className="font-display text-xl font-bold text-ink">Hydra</span>
        </Link>

        {!s ? (
          <div className="glass mt-16 rounded-3xl p-8 text-center">
            <h1 className="mt-3 font-display text-2xl font-semibold text-ink">This answer isn&apos;t here any more</h1>
            <p className="mt-2 text-sm text-ink-dim">The link may be wrong or the share was deleted.</p>
            <Link href="/" className="mt-6 inline-flex rounded-full bg-glow px-5 py-2.5 text-sm font-semibold text-abyss-0">
              Ask Hydra yourself
            </Link>
          </div>
        ) : (
          <>
            <div className="mt-10 text-xs text-ink-faint">
              Shared answer · {new Date(s.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
            </div>
            <p className="mt-2 text-xs text-ink-faint">Posted by a Hydra user. AI answers can be wrong, so check anything important.</p>
            <div className="mt-4 flex justify-end">
              <div
                className="max-w-[90%] whitespace-pre-wrap rounded-3xl bg-abyss-3 px-4 py-2.5 text-[17px] leading-relaxed text-ink"
              >
                {s.question}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2 text-xs">
              <PersonaMark persona={persona} size={20} />
              <span className="font-display font-semibold" style={{ color: "var(--ink)" }}>
                {persona.name}
              </span>
              {s.extra?.council && <span className="rounded-full border border-glow-2/40 px-2 py-0.5 text-xs text-ink-dim">Council verdict</span>}
              {head && (
                <span className="rounded-full border px-2 py-0.5 text-xs" style={{ borderColor: "var(--line)", color: inkOf(head.color) }}>
                  {head.name}
                </span>
              )}
            </div>
            <div className="mt-3">
              <Markdown content={s.answer} />
              {!!s.extra?.sources?.length && (
                <div className="mt-4 border-t border-line pt-3">
                  <div className="mb-2 text-xs font-semibold text-ink-faint">Sources</div>
                  <div className="flex flex-wrap gap-1.5">
                    {s.extra.sources.map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="flex max-w-[240px] items-center gap-2 rounded-xl border border-line bg-white/[0.03] px-2.5 py-1.5 text-xs text-ink-dim hover:border-glow/40 hover:text-ink"
                      >
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-glow text-xs font-bold text-abyss-0">{src.n}</span>
                        <span className="truncate">{src.host}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="glass mt-10 flex flex-col items-center gap-3 rounded-3xl p-6 text-center sm:flex-row sm:text-left">
              <div className="flex-1">
                <div className="font-display text-lg font-semibold text-ink">Got your own question?</div>
                <div className="text-sm text-ink-dim">Hydra answers with live web search, voices, Council Mode and Study Mode. Free.</div>
              </div>
              <Link
                href="/"
                className="shrink-0 rounded-full bg-glow px-5 py-2.5 text-sm font-semibold text-abyss-0"
              >
                Ask Hydra
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
