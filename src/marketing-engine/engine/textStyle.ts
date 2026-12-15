import { worldFromScreen } from "./camera";
import { archTitleFont, labelFromStroke } from "./mark";
import { shapeLocalRect } from "./shapes";
import { fontCssFromPx, layoutStyledText, type LaidLine } from "./textMeasure";
import type { Connector, Shape, TextAlign, TextList, TextStyle } from "./types";

export { TEXT_FONT, fontCssFromPx, layoutStyledText } from "./textMeasure";
export type { LaidLine } from "./textMeasure";

export const TEXT_SIZE_PRESETS = [
  { size: 16, label: "S" },
  { size: 20, label: "M" },
  { size: 24, label: "L" },
  { size: 32, label: "XL" },
  { size: 48, label: "2X" },
] as const;

export type ResolvedTextStyle = {
  fontSize: number;
  color: string;
  align: TextAlign;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  list: TextList;
  fontCss: string;
};

export function isTextStyleHost(item: Shape | Connector): boolean {
  if (!("kind" in item)) return true;
  if (item.kind === "image") return false;
  return (
    item.kind === "text" ||
    item.kind === "note" ||
    item.kind === "frame" ||
    item.kind === "stamp" ||
    item.kind === "arrow" ||
    Boolean(item.text)
  );
}

function isMobileText(): boolean {
  try {
    if (window.matchMedia("(any-pointer: coarse)").matches) return true;
    return Math.min(window.innerWidth, window.innerHeight) < 700;
  } catch {
    return false;
  }
}

/** World-unit floor so on-screen text is at least 16px on phones. */
function minWorldFont(): number {
  const fromBox = 20;
  if (!isMobileText()) return fromBox;
  return Math.max(fromBox, worldFromScreen(16));
}

export function fontSizeForShape(shape: Shape): number {
  if (shape.kind === "text") {
    return Math.max(minWorldFont(), Math.min(64, shape.size * 4.2));
  }
  const local = shapeLocalRect(shape);
  const span = Math.min(local.w, local.h);
  return Math.max(minWorldFont(), Math.min(64, span * 0.4));
}

export function fontSizeForArrow(size: number): number {
  return Math.max(minWorldFont(), labelFromStroke(size));
}

export function resolveTextStyle(host: Shape | Connector): ResolvedTextStyle {
  const ts = host.textStyle;
  const isShape = "kind" in host;
  let fontSize: number;
  if (ts?.fontSize != null) {
    fontSize = ts.fontSize;
  } else if (!isShape) {
    fontSize = fontSizeForArrow(host.size);
  } else if (host.kind === "stamp" && host.stampStyle === "arch") {
    const local = shapeLocalRect(host);
    fontSize = archTitleFont(local.w, local.h);
  } else {
    fontSize = fontSizeForShape(host);
  }

  const isNote = isShape && host.kind === "note";
  const isFrame = isShape && host.kind === "frame";
  const color = ts?.color ?? (isNote ? "#2a2620" : host.color);
  const align: TextAlign = ts?.align ?? (isNote || isFrame ? "left" : "center");
  const bold = ts?.bold ?? false;
  const italic = ts?.italic ?? false;
  const underline = ts?.underline ?? false;
  const list: TextList = ts?.list ?? "none";
  return {
    fontSize,
    color,
    align,
    bold,
    italic,
    underline,
    list,
    fontCss: fontCssFromPx(fontSize, bold, italic),
  };
}

export function resolveStampTitleStyle(shape: {
  x: number;
  y: number;
  w: number;
  h: number;
  color?: string;
  size?: number;
  text?: string;
  textStyle?: TextStyle;
}): ResolvedTextStyle {
  return resolveTextStyle({
    id: "",
    kind: "stamp",
    stampStyle: "arch",
    x: shape.x,
    y: shape.y,
    w: shape.w,
    h: shape.h,
    color: shape.color ?? "#f0ece4",
    size: shape.size ?? 5,
    bbox: [shape.x, shape.y, shape.x + shape.w, shape.y + shape.h],
    text: shape.text,
    textStyle: shape.textStyle,
  });
}

export function textPad(shape: Shape): { x: number; y: number } {
  const font = resolveTextStyle(shape).fontSize;
  return { x: Math.max(18, font * 0.55), y: Math.max(14, font * 0.45) };
}

export function textWrapWidth(shape: Shape): number {
  const local = shapeLocalRect(shape);
  return Math.max(24, local.w - textPad(shape).x);
}

export function drawLaidLines(
  ctx: CanvasRenderingContext2D,
  lines: readonly LaidLine[],
  y0: number,
  lineH: number,
  style: Pick<ResolvedTextStyle, "align" | "color" | "fontCss" | "fontSize" | "underline">,
  box: { left: number; mid: number; right: number },
): void {
  ctx.save();
  ctx.font = style.fontCss;
  ctx.fillStyle = style.color;
  ctx.strokeStyle = style.color;
  ctx.lineWidth = 1;
  ctx.lineCap = "butt";
  ctx.textBaseline = "middle";
  ctx.textAlign = style.align;
  let y = y0;
  for (const line of lines) {
    const x =
      style.align === "left" ? box.left + line.indent : style.align === "right" ? box.right : box.mid;
    ctx.fillText(line.text, x, y);
    if (style.underline && line.text) {
      const w = ctx.measureText(line.text).width;
      const x0 = style.align === "left" ? x : style.align === "right" ? x - w : x - w / 2;
      const uy = y + style.fontSize * 0.42;
      ctx.beginPath();
      ctx.moveTo(x0, uy);
      ctx.lineTo(x0 + w, uy);
      ctx.stroke();
    }
    y += lineH;
  }
  ctx.restore();
}

export function layoutHostText(
  raw: string,
  wrapW: number,
  host: Shape | Connector,
): ReturnType<typeof layoutStyledText> {
  const style = resolveTextStyle(host);
  return layoutStyledText(raw, wrapW, style.fontCss, style.list);
}
