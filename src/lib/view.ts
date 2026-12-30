"use client";

import { create } from "zustand";

export const VIEWS = ["chat", "study", "research", "workspace", "memory"] as const;
export type View = (typeof VIEWS)[number];

export const viewFromUrl = (search: string): View => {
  const v = new URLSearchParams(search).get("view");
  return VIEWS.find((x) => x === v) ?? "chat";
};

const urlFor = (v: View) => (v === "chat" ? "/" : `/?view=${v}`);

/** Which screen the main area shows. Each has its own address, so Back and links work. */
export const useView = create<{ view: View; setView: (v: View) => void }>((set, get) => ({
  view: "chat",
  setView: (view) => {
    if (get().view === view) return;
    set({ view });
    if (typeof window !== "undefined") window.history.pushState(null, "", urlFor(view));
  },
}));

/** Start from the address bar and follow Back / Forward. */
export function initView() {
  const sync = () => useView.setState({ view: viewFromUrl(location.search) });
  sync();
  window.addEventListener("popstate", sync);
  return () => window.removeEventListener("popstate", sync);
}
