"use client";

import { useState } from "react";
import { GitCompareArrows } from "lucide-react";
import { Btn, headName, Problem } from "./lab/bits";
import { labCall } from "@/lib/lab";
import { getHead } from "@/lib/models";
import { inkOf } from "@/lib/theme";
import { useHydra, type Message } from "@/lib/store";

/** After a Council answer: lay out where the heads actually differ. One extra AI call, only on request. */
export default function DisagreementMap({ msg, question }: { msg: Message; question: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const answers = Object.entries(msg.council!.heads)
    .filter(([, h]) => h.status === "done" && h.content)
    .map(([head, h]) => ({ head, text: h.content }));
  const map = msg.council!.map;
  if (answers.length < 2) return null;

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const { data, head } = await labCall<Omit<NonNullable<typeof map>, "by">>("compare", { question, answers });
      const st = useHydra.getState();
      const chat = st.chats.find((c) => c.messages.some((m) => m.id === msg.id));
      if (chat) st.patchMessage(chat.id, msg.id, (m) => ({ council: { ...m.council!, map: { ...data, by: head } } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work");
    } finally {
      setBusy(false);
    }
  };

  if (!map)
    return (
      <div className="mt-4 space-y-2 border-t border-line pt-3">
        <Btn onClick={() => void run()} busy={busy}>
          {!busy && <GitCompareArrows size={15} />} Show where the heads disagree
        </Btn>
        {error && <Problem>{error}</Problem>}
      </div>
    );
  return (
    <section className="mt-4 border-t border-line pt-4" aria-label="Where the heads disagree">
      <h3 className="text-sm font-semibold text-ink">{map.disagree.length ? "Where the heads disagree" : "The heads agree on this one"}</h3>
      {map.disagree.map((d) => (
        <div key={d.topic} className="mt-3">
          <p className="text-sm font-medium text-ink">{d.topic}</p>
          <dl className="mt-1 space-y-1">
            {d.positions.map((p) => (
              <div key={p.head} className="flex flex-col gap-x-3 text-sm sm:flex-row">
                <dt className="w-20 shrink-0 font-semibold" style={{ color: inkOf(getHead(p.head).color) }}>
                  {headName(p.head)}
                </dt>
                <dd className="text-ink-dim">{p.says}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
      {map.agree.length > 0 && (
        <div className="mt-3">
          <p className="text-sm font-medium text-ink">Common ground</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-ink-dim">
            {map.agree.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-3 text-xs text-ink-faint">Compared by {headName(map.by)}. Agreement isn&apos;t proof: models can share the same mistake.</p>
    </section>
  );
}
