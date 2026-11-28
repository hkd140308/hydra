"use client";

import { create } from "zustand";

/** Which overlay is open (shared so the command palette can open anything). */
interface UI {
  settings: boolean;
  memory: boolean;
  palette: boolean;
  calling: boolean;
  personaBuilder: { open: boolean; editId: string | null };
  set: (p: Partial<Omit<UI, "set" | "openBuilder">>) => void;
  openBuilder: (editId?: string | null) => void;
}

export const useUI = create<UI>((set) => ({
  settings: false,
  memory: false,
  palette: false,
  calling: false,
  personaBuilder: { open: false, editId: null },
  set: (p) => set(p),
  openBuilder: (editId = null) => set({ personaBuilder: { open: true, editId } }),
}));
