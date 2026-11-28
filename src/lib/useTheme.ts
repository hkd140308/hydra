"use client";

import { useHydra } from "./store";
import { getTheme, themed, type Theme } from "./theme";

export function useTheme(): Theme {
  return getTheme(useHydra((s) => s.settings.theme));
}

/** A persona's accent in the current theme (Hydra's own cyan follows the skin). */
export function usePersonaColor(color: string): string {
  return themed(color, useTheme());
}

export function currentTheme(): Theme {
  return getTheme(useHydra.getState().settings.theme);
}
