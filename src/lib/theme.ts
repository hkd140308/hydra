/** Hydra's skins. CSS variables live in globals.css; this file holds the same colours for 3D/canvas code. */

export type ThemeId = "abyss" | "neon" | "gold" | "crimson";

export interface Theme {
  id: ThemeId;
  name: string;
  tagline: string;
  glow: string;
  glow2: string;
  glow3: string;
  /** colours of the creature's three necks: [left, middle, right] */
  heads: [string, string, string];
  /** background: [top glow, mid, deep, edge] */
  bg: [string, string, string, string];
  /** plankton hues (HSL degrees) */
  hues: [number, number];
  /** light-shaft colour (r,g,b) */
  shaft: string;
  /** soundtrack index that matches the mood */
  track: number;
  emoji: string;
}

export const THEMES: Theme[] = [
  {
    id: "abyss",
    name: "Abyss",
    tagline: "Bioluminescent deep ocean",
    glow: "#3ef2e0",
    glow2: "#a78bfa",
    glow3: "#60a5fa",
    heads: ["#a78bfa", "#3ef2e0", "#5eead4"],
    bg: ["#0b3352", "#061a33", "#030a18", "#01040b"],
    hues: [172, 258],
    shaft: "120, 230, 255",
    track: 0,
    emoji: "🌊",
  },
  {
    id: "neon",
    name: "Cyber Neon",
    tagline: "Synthwave city at midnight",
    glow: "#ff3ec9",
    glow2: "#22d3ee",
    glow3: "#facc15",
    heads: ["#22d3ee", "#ff3ec9", "#fde047"],
    bg: ["#3a0b4a", "#1a0830", "#0b0518", "#05020b"],
    hues: [318, 190],
    shaft: "255, 90, 220",
    track: 1,
    emoji: "🌆",
  },
  {
    id: "gold",
    name: "Royal Gold",
    tagline: "Treasure of the dragon's hoard",
    glow: "#fbbf24",
    glow2: "#fde68a",
    glow3: "#f59e0b",
    heads: ["#fde68a", "#fbbf24", "#f59e0b"],
    bg: ["#3a2a08", "#1c1406", "#0d0a04", "#050402"],
    hues: [44, 30],
    shaft: "255, 210, 120",
    track: 2,
    emoji: "👑",
  },
  {
    id: "crimson",
    name: "Crimson Dragon",
    tagline: "Fire, embers and smoke",
    glow: "#f43f5e",
    glow2: "#fb923c",
    glow3: "#ef4444",
    heads: ["#fb923c", "#f43f5e", "#fbbf24"],
    bg: ["#4a0b14", "#24060c", "#120306", "#070102"],
    hues: [352, 22],
    shaft: "255, 110, 90",
    track: 3,
    emoji: "🔥",
  },
];

export function getTheme(id: string | undefined): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

const BASE_TO_SLOT: Record<string, "glow" | "glow2" | "glow3"> = {
  "#3ef2e0": "glow",
  "#5ffbf1": "glow",
  "#a78bfa": "glow2",
  "#60a5fa": "glow3",
};

/** Map one of Abyss' accent colours to the current theme's equivalent (other colours pass through). */
export function themed(color: string, theme: Theme): string {
  const slot = BASE_TO_SLOT[color.toLowerCase()];
  return slot ? theme[slot] : color;
}

/** A bright accent made readable as text: unchanged at night, darkened by day. */
export const inkOf = (color: string) => `color-mix(in srgb, ${color} var(--tint), #04202c)`;
