import type { BgPattern } from "../canvas/background";
import { STROKE_STYLES, type StrokeStyle } from "../canvas/scene";

/** Discrete choices only. A continuous control offers values nobody wants. */
export const SIZES = [1.5, 3, 5, 8, 12, 18] as const;
export const OPACITIES = [0.2, 0.4, 0.6, 0.8, 1] as const;
export const GAPS = [14, 22, 32, 44] as const;
export const CONTRASTS = [0.25, 0.5, 0.75, 1] as const;
export const BACKGROUNDS: readonly BgPattern[] = ["none", "dots", "grid", "lines"];
export const THEMES = ["night", "paper"] as const;
export const SNAPS = ["off", "on"] as const;
export const FINGER_DRAWS = ["off", "on"] as const;
export type Theme = (typeof THEMES)[number];
export type Snap = (typeof SNAPS)[number];
export type FingerDraws = (typeof FINGER_DRAWS)[number];

export const STYLE_LABEL: Record<StrokeStyle, string> = { solid: "solid", dash: "dash", dot: "dot", dashdot: "dash-dot" };
/** Width the style cells draw at, so a pattern reads at any pen size. */
export const STYLE_PREVIEW_PX = 1.8;

/** Foreground of each theme; previews and the background pattern draw in it. */
export const THEME_INK: Record<Theme, string> = { night: "#f0ece4", paper: "#1e1e1e" };
/** Must match `--paper` in index.css for each theme. */
export const THEME_PAPER: Record<Theme, string> = { night: "#1a1916", paper: "#f7f5f0" };

/**
 * Eight hue columns × three shades (light, mid, dark). Positions never change between
 * sessions, so the hand learns where a colour is.
 */
export const PALETTE: readonly (readonly string[])[] = [
  ["#f8a5a5", "#fbc28d", "#f7e08a", "#a8dfa0", "#9fdcd6", "#a9c5f5", "#c8b6f5", "#f5b3d6"],
  ["#e5484d", "#f0821a", "#e8b512", "#3f9f45", "#1f9e94", "#3b72e0", "#7a5ce0", "#d6439a"],
  ["#a1262b", "#a8530b", "#9a7608", "#23642a", "#0f625c", "#1f448f", "#4b3399", "#8f2463"],
];
export const NEUTRALS: readonly string[] = ["#ffffff", "#f0ece4", "#c9c4ba", "#a39e93", "#6f6b63", "#45423c", "#26241f", "#000000"];
export const RECENT_MAX = 8;

export type Settings = {
  penStyle: StrokeStyle;
  penSize: number;
  penColor: string;
  penOpacity: number;
  recent: string[];
  bgPattern: BgPattern;
  bgGap: number;
  bgContrast: number;
  snap: Snap;
  /** Off: after a pen is seen, a finger pans. On: a finger uses the tool. */
  fingerDraws: FingerDraws;
  theme: Theme;
};

export const DEFAULTS: Settings = {
  penStyle: "solid",
  penSize: 3,
  penColor: "#f0ece4",
  penOpacity: 1,
  recent: [],
  bgPattern: "none",
  bgGap: 22,
  bgContrast: 0.5,
  snap: "off",
  fingerDraws: "off",
  theme: "night",
};

export const KEYS: Record<keyof Settings, string> = {
  penStyle: "ic-pen-style",
  penSize: "ic-pen-size",
  penColor: "ic-pen-color",
  penOpacity: "ic-pen-opacity",
  recent: "ic-pen-recent",
  bgPattern: "ic-canvas-pattern",
  bgGap: "ic-canvas-gap",
  bgContrast: "ic-canvas-contrast",
  snap: "ic-canvas-snap",
  fingerDraws: "ic-finger-draws",
  theme: "ic-theme",
};

const HEX = /^#[0-9a-f]{6}$/;

export function normalizeHex(value: string): string | null {
  const v = value.trim().toLowerCase();
  const full = /^#?[0-9a-f]{3}$/.test(v) ? `#${v.replace("#", "").replace(/./g, (c) => c + c)}` : v.startsWith("#") ? v : `#${v}`;
  return HEX.test(full) ? full : null;
}

function oneOf<T>(raw: string | null, options: readonly T[], parse: (s: string) => T, fallback: T): T {
  if (raw === null) return fallback;
  const v = parse(raw);
  return options.includes(v) ? v : fallback;
}

/** Reads every setting, falling back per key when a stored value is missing or not an allowed choice. */
export function readSettings(get: (key: string) => string | null): Settings {
  let recent: string[] = [];
  try {
    const raw = JSON.parse(get(KEYS.recent) ?? "[]") as unknown;
    if (Array.isArray(raw)) recent = raw.filter((c): c is string => typeof c === "string" && HEX.test(c)).slice(0, RECENT_MAX);
  } catch {
    recent = [];
  }
  return {
    penStyle: oneOf(get(KEYS.penStyle), STROKE_STYLES, (s) => s as StrokeStyle, DEFAULTS.penStyle),
    penSize: oneOf(get(KEYS.penSize), SIZES as readonly number[], Number, DEFAULTS.penSize),
    penColor: normalizeHex(get(KEYS.penColor) ?? "") ?? DEFAULTS.penColor,
    penOpacity: oneOf(get(KEYS.penOpacity), OPACITIES as readonly number[], Number, DEFAULTS.penOpacity),
    recent,
    bgPattern: oneOf(get(KEYS.bgPattern), BACKGROUNDS, (s) => s as BgPattern, DEFAULTS.bgPattern),
    bgGap: oneOf(get(KEYS.bgGap), GAPS as readonly number[], Number, DEFAULTS.bgGap),
    bgContrast: oneOf(get(KEYS.bgContrast), CONTRASTS as readonly number[], Number, DEFAULTS.bgContrast),
    snap: oneOf(get(KEYS.snap), SNAPS, (s) => s as Snap, DEFAULTS.snap),
    fingerDraws: oneOf(get(KEYS.fingerDraws), FINGER_DRAWS, (s) => s as FingerDraws, DEFAULTS.fingerDraws),
    theme: oneOf(get(KEYS.theme), THEMES, (s) => s as Theme, DEFAULTS.theme),
  };
}

export function encodeSetting<K extends keyof Settings>(key: K, value: Settings[K]): string {
  return key === "recent" ? JSON.stringify(value) : String(value);
}

/** Most recent first, no duplicates, at most eight. */
export function pushRecent(recent: readonly string[], color: string): string[] {
  return [color, ...recent.filter((c) => c !== color)].slice(0, RECENT_MAX);
}

/** `[` and `]`: one size cell down or up, stopping at the ends. */
export function stepSize(size: number, dir: 1 | -1): number {
  const i = SIZES.indexOf(size as (typeof SIZES)[number]);
  const next = Math.min(SIZES.length - 1, Math.max(0, (i < 0 ? 1 : i) + dir));
  return SIZES[next]!;
}
