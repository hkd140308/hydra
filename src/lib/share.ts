"use client";

import { supabase } from "./supabase";
import type { Source } from "./cite";

export interface ShareInput {
  question: string;
  answer: string;
  persona: string;
  head?: string;
  sources?: Source[];
  council?: boolean;
}

/** Save a public snapshot of one Q&A and return its link. */
export async function createShare(s: ShareInput): Promise<string> {
  const id = crypto.randomUUID();
  const { error } = await supabase()
    .from("shared_answers")
    .insert({
      id,
      question: s.question.slice(0, 4000) || "(no question)",
      answer: s.answer.slice(0, 40000),
      persona: s.persona,
      head: s.head ?? null,
      extra: { sources: (s.sources ?? []).slice(0, 10), council: !!s.council },
    });
  if (error) {
    if (/relation|does not exist|schema cache/i.test(error.message)) throw new Error("Sharing isn't set up yet (database update needed).");
    throw new Error("Couldn't create the link. Please try again.");
  }
  return `${window.location.origin}/s/${id}`;
}

/** Open the phone's share sheet, or copy the link on laptops. Returns what happened. */
export async function shareLink(url: string, title: string): Promise<"shared" | "copied"> {
  if (typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ title: "Hydra", text: title, url });
      return "shared";
    } catch {
      /* cancelled: fall back to copying */
    }
  }
  await navigator.clipboard.writeText(url);
  return "copied";
}
