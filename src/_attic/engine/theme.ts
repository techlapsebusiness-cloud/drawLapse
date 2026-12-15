export type PaperTheme = "cream" | "paper" | "night";
export type DrawMode = "sketch" | "arch";

/** Uniform architecture node. Importance comes from position. */
export const NODE_W = 150;
export const NODE_H = 56;
export const NODE_RADIUS = 7;
export const NODE_ACCENT = 4;
/** 1px node, 1.6px wire, 2.4px bulk data. */
export const STROKE_NODE = 1;
export const STROKE_WIRE = 1.6;
export const STROKE_DATA = 2.4;
export const GUIDE_COLOR = "#6965db";
/** Board grid spacing in world units; snapping keeps its own finer SNAP_GRID. */
export const GRID_STEP = 48;

/** Grid spacing at `scale`, doubled when zoomed out so the dots stay readable. */
export function gridStep(scale: number): number {
  return scale >= 0.8 ? GRID_STEP : GRID_STEP * 2;
}

/** Night-paper cream ink — invisible on a white PDF / print page. */
export const NIGHT_INK = "#f0ece4";
export const PRINT_INK = "#1e1e1e";

let printInkActive = false;
let printPageFill: string | null = null;

export function setPrintInkActive(on: boolean, pageFill?: string): void {
  printInkActive = on;
  printPageFill = on ? (pageFill ?? "#ffffff") : null;
}

export function isPrintInkActive(): boolean {
  return printInkActive;
}

/** Page color while exporting to paper — label knockouts must match this, not Night. */
export function printPageFillColor(): string | null {
  return printPageFill;
}

function parseRgb(color: string): { r: number; g: number; b: number } | null {
  const hex = color.trim().toLowerCase();
  if (hex.startsWith("#")) {
    let h = hex.slice(1);
    if (h.length === 3) h = `${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`;
    if (h.length < 6) return null;
    return {
      r: Number.parseInt(h.slice(0, 2), 16),
      g: Number.parseInt(h.slice(2, 4), 16),
      b: Number.parseInt(h.slice(4, 6), 16),
    };
  }
  const m = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(hex);
  if (!m) return null;
  return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) };
}

/** 0 = black, 1 = white. */
export function colorLuminance(color: string): number | null {
  const rgb = parseRgb(color);
  if (!rgb || [rgb.r, rgb.g, rgb.b].some((n) => Number.isNaN(n))) return null;
  const lin = (c: number): number => {
    const s = Math.max(0, Math.min(255, c)) / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b);
}

/** Swap night cream / near-white ink for dark ink on a light page. */
export function toPrintInk(color: string): string {
  const lum = colorLuminance(color);
  if (lum == null) return color;
  return lum >= 0.55 ? PRINT_INK : color;
}

export function fillNeedsPrintInk(fill: string): boolean {
  const lum = colorLuminance(fill);
  return lum != null && lum >= 0.6;
}

export type PaperPalette = {
  paper: string;
  ui: string;
  ink: string;
  muted: string;
  border: string;
  hover: string;
  pressed: string;
  grid: string;
  zoom: string;
};

export const PAPER_THEMES: Record<PaperTheme, PaperPalette> = {
  cream: {
    paper: "#f4f1ea",
    ui: "#fffdf8",
    ink: "#2a2620",
    muted: "#5c564c",
    border: "#d8d2c6",
    hover: "#f3eee5",
    pressed: "#ece6da",
    grid: "#c8c2b4",
    zoom: "#4a453c",
  },
  paper: {
    paper: "#ffffff",
    ui: "#f7f7f5",
    ink: "#1e1e1e",
    muted: "#6b6b6b",
    border: "#d3d3d0",
    hover: "#efefed",
    pressed: "#e4e4e1",
    grid: "#d0d0cc",
    zoom: "#6b6b6b",
  },
  night: {
    paper: "#1a1916",
    ui: "#242320",
    ink: "#f0ece4",
    muted: "#a39e93",
    border: "#3d3b36",
    hover: "#2e2c28",
    pressed: "#3a3833",
    grid: "#3a3833",
    zoom: "#a39e93",
  },
};

export const PAPER_THEME_LIST: { id: PaperTheme; label: string }[] = [
  { id: "night", label: "Night" },
  { id: "paper", label: "Paper" },
];

/** Stable per-id phase for live motion. Not stored on the shape. */
export function hashId(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function storedTheme(key: string): PaperTheme | null {
  try {
    const value = localStorage.getItem(key);
    if (value === "cream") return "paper";
    if (value === "paper" || value === "night") return value;
  } catch {
    /* ignore */
  }
  return null;
}

export function readStoredPaper(): PaperTheme {
  return storedTheme("ic-theme") ?? storedTheme("ic-paper") ?? "night";
}

export function persistPaper(paper: PaperTheme): void {
  try {
    localStorage.setItem("ic-theme", paper);
  } catch {
    /* ignore */
  }
}

export function readStoredDrawMode(): DrawMode {
  return "arch";
}

export function persistDrawMode(mode: DrawMode): void {
  try {
    localStorage.setItem("ic-draw", mode);
  } catch {
    /* ignore */
  }
}
