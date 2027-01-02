/** Hydra's skins. CSS variables live in globals.css; this file holds the matching colours for 3D and swatches. */

export type ThemeId = "abyss" | "neon" | "gold" | "crimson";

export interface Theme {
  id: ThemeId;
  name: string;
  tagline: string;
  /** accent at night */
  glow: string;
  /** accent by day */
  accentDay: string;
  /** the creature's body */
  body: string;
  /** page colour at night */
  page: string;
  /** soundtrack index that matches the mood */
  track: number;
}

export const THEMES: Theme[] = [
  { id: "abyss", name: "Abyss", tagline: "Deep-sea green", glow: "#74c8b9", accentDay: "#0b6257", body: "#1d6f65", page: "#121716", track: 0 },
  { id: "neon", name: "Cyber Neon", tagline: "Magenta on plum", glow: "#ee8fcb", accentDay: "#9b1f72", body: "#8d2f6e", page: "#17131a", track: 1 },
  { id: "gold", name: "Royal Gold", tagline: "Brass and parchment", glow: "#e3b95c", accentDay: "#775200", body: "#a3782a", page: "#171510", track: 2 },
  { id: "crimson", name: "Crimson Dragon", tagline: "Ember red", glow: "#f09a94", accentDay: "#a3253a", body: "#9c3140", page: "#181313", track: 3 },
];

export function getTheme(id: string | undefined): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

/** Hydra's own persona colour (and the old cyan saved in custom personas) follows the skin; other colours pass through. */
const SKIN_COLORS = new Set(["#3ef2e0", "#5ffbf1"]);
export function themed(color: string, theme: Theme): string {
  return SKIN_COLORS.has(color.toLowerCase()) ? theme.glow : color;
}

/** A head's or persona's colour made readable as text, by day and at night. */
export const inkOf = (color: string) => `color-mix(in srgb, ${color} var(--tint), var(--ink))`;
