import type { TextList } from "./types";

export const TEXT_FONT = '"IBM Plex Sans", ui-sans-serif, system-ui, sans-serif';
export const MONO_FONT = '"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace';

let measureCtx: CanvasRenderingContext2D | null = null;

function measureContext(): CanvasRenderingContext2D {
  if (!measureCtx) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D measure context unavailable");
    measureCtx = ctx;
  }
  return measureCtx;
}

export function fontCssFromPx(fontPx: number, bold = false, italic = false): string {
  return `${italic ? "italic " : ""}${bold ? 600 : 500} ${fontPx}px ${TEXT_FONT}`;
}

function cssFont(font: number | string): string {
  return typeof font === "number" ? fontCssFromPx(font) : font;
}

export function fontPxFrom(font: number | string): number {
  if (typeof font === "number") return font;
  const match = /([\d.]+)px/.exec(font);
  return match ? Number(match[1]) : 20;
}

export type LaidLine = { text: string; indent: number };

export function wrapLines(text: string, maxWidth: number, font: number | string): string[] {
  const ctx = measureContext();
  ctx.font = cssFont(font);
  const out: string[] = [];
  for (const paragraph of text.split("\n")) {
    if (paragraph === "") {
      out.push("");
      continue;
    }
    const words = paragraph.split(/\s+/);
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= maxWidth || !line) {
        line = next;
        continue;
      }
      out.push(line);
      line = word;
    }
    if (line) out.push(line);
  }
  return out.length > 0 ? out : [""];
}

export function measureLines(
  lines: readonly string[],
  font: number | string,
): { w: number; h: number; lineH: number } {
  const ctx = measureContext();
  ctx.font = cssFont(font);
  const lineH = fontPxFrom(font) * 1.25;
  let w = 0;
  for (const line of lines) {
    w = Math.max(w, ctx.measureText(line).width);
  }
  return { w, h: Math.max(lineH, lines.length * lineH), lineH };
}

/** Wrap + optional list prefixes. Numbering is per `\n` paragraph, not per wrap. */
export function layoutStyledText(
  raw: string,
  maxWidth: number,
  font: number | string,
  list: TextList = "none",
): { lines: LaidLine[]; w: number; h: number; lineH: number } {
  const ctx = measureContext();
  const fontCss = cssFont(font);
  ctx.font = fontCss;
  const lineH = fontPxFrom(font) * 1.25;
  const lines: LaidLine[] = [];

  if (list === "none") {
    for (const text of wrapLines(raw, maxWidth, fontCss)) {
      lines.push({ text, indent: 0 });
    }
  } else {
    const paragraphs = raw.split("\n");
    paragraphs.forEach((paragraph, index) => {
      const prefix = list === "bullet" ? "• " : `${index + 1}. `;
      const prefixW = ctx.measureText(prefix).width;
      const innerW = Math.max(16, maxWidth - prefixW);
      const wrapped = wrapLines(paragraph, innerW, fontCss);
      wrapped.forEach((frag, i) => {
        if (i === 0) lines.push({ text: `${prefix}${frag}`, indent: 0 });
        else lines.push({ text: frag, indent: prefixW });
      });
    });
  }

  if (lines.length === 0) lines.push({ text: "", indent: 0 });

  let w = 0;
  for (const line of lines) {
    w = Math.max(w, line.indent + ctx.measureText(line.text).width);
  }
  return { lines, w, h: Math.max(lineH, lines.length * lineH), lineH };
}
