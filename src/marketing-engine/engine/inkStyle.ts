import type { InkLineStyle, Point, Stroke } from "./types.ts";

export type { InkLineStyle };

export const INK_LINE_STYLES: readonly InkLineStyle[] = ["solid", "dotted", "dashed", "zigzag", "wavy"];

export const INK_LINE_LABELS: Record<InkLineStyle, string> = {
  solid: "Solid",
  dotted: "Dotted",
  dashed: "Dashed",
  zigzag: "Zigzag",
  wavy: "Wavy",
};

export const DOT_INTERVAL = 2.6;
export const DASH_ON = 4.2;
export const DASH_GAP = 2.4;
export const ZIGZAG_AMP = 1.55;
export const ZIGZAG_PERIOD = 3.2;
export const WAVY_AMP = 1.25;
export const WAVY_PERIOD = 5.2;

export type InkDot = { x: number; y: number; r: number };

export type StyledInk =
  | { kind: "ribbon"; polylines: Point[][]; firstTaper: boolean; lastTaper: boolean }
  | { kind: "dots"; dots: InkDot[] };

export function isInkLineStyle(value: unknown): value is InkLineStyle {
  return (
    value === "solid" || value === "dotted" || value === "dashed" || value === "zigzag" || value === "wavy"
  );
}

export function lineStyleOf(stroke: { lineStyle?: unknown } | null | undefined): InkLineStyle {
  return isInkLineStyle(stroke?.lineStyle) ? stroke.lineStyle : "solid";
}

export function inkStylePad(style: InkLineStyle, size: number): number {
  if (style === "zigzag") return size * 1.6;
  if (style === "wavy") return size * 1.35;
  return 0;
}

export function strokeBboxPad(stroke: Stroke): number {
  return stroke.size + inkStylePad(lineStyleOf(stroke), stroke.size);
}

export function polylineArcLength(points: readonly { x: number; y: number }[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;
    len += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return len;
}

function lerpPoint(a: Point, b: Point, t: number): Point {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    p: a.p + (b.p - a.p) * t,
    t: a.t !== undefined && b.t !== undefined ? a.t + (b.t - a.t) * t : (a.t ?? b.t),
    alt: a.alt !== undefined && b.alt !== undefined ? a.alt + (b.alt - a.alt) * t : (a.alt ?? b.alt),
    az: a.az !== undefined && b.az !== undefined ? a.az + (b.az - a.az) * t : (a.az ?? b.az),
  };
}

export function resamplePolyline(points: readonly Point[], spacing: number): Point[] {
  if (points.length === 0) return [];
  const first = points[0];
  if (!first) return [];
  if (points.length === 1 || spacing <= 0) return points.map((point) => ({ ...point }));
  const out: Point[] = [{ ...first }];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (seg < 1e-8) continue;
    let consumed = 0;
    while (carry + (seg - consumed) >= spacing) {
      const need = spacing - carry;
      consumed += need;
      out.push(lerpPoint(a, b, consumed / seg));
      carry = 0;
    }
    carry += seg - consumed;
  }
  const last = points[points.length - 1];
  const tail = out[out.length - 1];
  if (!last || !tail) return out;
  if (Math.hypot(last.x - tail.x, last.y - tail.y) > spacing * 0.2) out.push({ ...last });
  else out[out.length - 1] = { ...last };
  return out;
}

function chaikinOnce(points: readonly Point[]): Point[] {
  if (points.length < 3) return points.map((point) => ({ ...point }));
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return points.map((point) => ({ ...point }));
  const out: Point[] = [{ ...first }];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (!a || !b) continue;
    out.push(lerpPoint(a, b, 0.25), lerpPoint(a, b, 0.75));
  }
  out.push({ ...last });
  return out;
}

function tangentAtArc(points: readonly Point[], i: number, window: number): { x: number; y: number } {
  const win = Math.max(1e-4, window);
  let back = i;
  let sBack = 0;
  while (back > 0 && sBack < win) {
    const a = points[back];
    const b = points[back - 1];
    if (!a || !b) break;
    sBack += Math.hypot(a.x - b.x, a.y - b.y);
    back -= 1;
  }
  let fwd = i;
  let sFwd = 0;
  while (fwd < points.length - 1 && sFwd < win) {
    const a = points[fwd];
    const b = points[fwd + 1];
    if (!a || !b) break;
    sFwd += Math.hypot(b.x - a.x, b.y - a.y);
    fwd += 1;
  }
  const prev = points[back];
  const next = points[fwd];
  if (!prev || !next) return { x: 1, y: 0 };
  const dx = next.x - prev.x;
  const dy = next.y - prev.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-8) return { x: 1, y: 0 };
  return { x: dx / len, y: dy / len };
}

function offsetPerp(
  points: readonly Point[],
  offsetAt: (s: number) => number,
  tangentWindow: number,
): Point[] {
  let s = 0;
  return points.map((point, i) => {
    if (i > 0) {
      const prev = points[i - 1];
      if (prev) s += Math.hypot(point.x - prev.x, point.y - prev.y);
    }
    const t = tangentAtArc(points, i, tangentWindow);
    const mag = offsetAt(s);
    return { ...point, x: point.x + -t.y * mag, y: point.y + t.x * mag };
  });
}

function pinEnds(deformed: Point[], source: readonly Point[]): Point[] {
  const first = source[0];
  const last = source[source.length - 1];
  if (first && deformed[0]) deformed[0] = { ...first };
  if (last && deformed.length > 0) deformed[deformed.length - 1] = { ...last };
  return deformed;
}

export function sliceDashes(points: readonly Point[], dash: number, gap: number): Point[][] {
  if (points.length < 2 || dash <= 0) return points.length >= 2 ? [points.map((p) => ({ ...p }))] : [];
  const period = dash + Math.max(0, gap);
  const slices: Point[][] = [];
  let cur: Point[] = [];
  let s = 0;
  const flush = (): void => {
    if (cur.length >= 2) slices.push(cur);
    cur = [];
  };
  const start = points[0];
  if (start) cur.push({ ...start });
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen < 1e-8) continue;
    let segPos = 0;
    while (segPos < segLen - 1e-8) {
      const sNow = s + segPos;
      const phase = ((sNow % period) + period) % period;
      const isOn = phase < dash;
      const remainInPhase = (isOn ? dash : period) - phase;
      const take = Math.min(segLen - segPos, remainInPhase);
      const tEnd = (segPos + take) / segLen;
      const p = lerpPoint(a, b, tEnd);
      if (isOn) {
        if (cur.length === 0) cur.push(lerpPoint(a, b, segPos / segLen));
        cur.push(p);
      } else {
        flush();
      }
      segPos += take;
    }
    s += segLen;
  }
  flush();
  return slices;
}

export function stampDots(
  points: readonly Point[],
  interval: number,
  radiusAt: (point: Point, index: number) => number,
): InkDot[] {
  if (points.length === 0) return [];
  const first = points[0];
  if (!first) return [];
  const dots: InkDot[] = [{ x: first.x, y: first.y, r: radiusAt(first, 0) }];
  if (points.length === 1 || interval <= 0) return dots;
  let acc = 0;
  let next = interval;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    const start = acc;
    acc += seg;
    while (next <= acc + 1e-6) {
      const t = seg < 1e-8 ? 1 : (next - start) / seg;
      const p = lerpPoint(a, b, Math.min(1, Math.max(0, t)));
      dots.push({ x: p.x, y: p.y, r: radiusAt(p, i) });
      next += interval;
    }
  }
  return dots;
}

function resampleFor(stroke: Stroke): Point[] {
  return resamplePolyline(stroke.points, Math.max(0.6, stroke.size * 0.35));
}

function dotRadius(stroke: Stroke, point: Point): number {
  const press = Number.isFinite(point.p) ? Math.min(1, Math.max(0.02, point.p)) : 0.5;
  return Math.max(0.85, (stroke.size / 2) * (0.62 + 0.5 * press));
}

export function styledInkPaths(stroke: Stroke): StyledInk {
  const style = lineStyleOf(stroke);
  const size = Math.max(0.5, stroke.size);
  if (stroke.points.length === 0) {
    return { kind: "ribbon", polylines: [], firstTaper: true, lastTaper: true };
  }
  if (style === "solid") {
    return { kind: "ribbon", polylines: [stroke.points], firstTaper: true, lastTaper: true };
  }
  const sampled = chaikinOnce(resampleFor(stroke));
  if (sampled.length < 2) {
    return { kind: "ribbon", polylines: [sampled], firstTaper: true, lastTaper: true };
  }
  if (style === "dotted") {
    return {
      kind: "dots",
      dots: stampDots(sampled, size * DOT_INTERVAL, (point) => dotRadius(stroke, point)),
    };
  }
  if (style === "dashed") {
    return {
      kind: "ribbon",
      polylines: sliceDashes(sampled, size * DASH_ON, size * DASH_GAP),
      firstTaper: true,
      lastTaper: true,
    };
  }
  if (style === "zigzag") {
    const period = Math.max(1, size * ZIGZAG_PERIOD);
    const amp = size * ZIGZAG_AMP;
    const deformed = pinEnds(
      offsetPerp(
        sampled,
        (s) => {
          const frac = s / period - Math.floor(s / period);
          return amp * (1 - 4 * Math.abs(frac - 0.5));
        },
        0.75 * period,
      ),
      sampled,
    );
    return { kind: "ribbon", polylines: [deformed], firstTaper: true, lastTaper: true };
  }
  const period = Math.max(1, size * WAVY_PERIOD);
  const amp = size * WAVY_AMP;
  const deformed = pinEnds(
    offsetPerp(sampled, (s) => amp * Math.sin((s / period) * Math.PI * 2), 0.75 * period),
    sampled,
  );
  return { kind: "ribbon", polylines: [deformed], firstTaper: true, lastTaper: true };
}

export function nextInkLineStyle(current: InkLineStyle): InkLineStyle {
  const i = INK_LINE_STYLES.indexOf(current);
  return INK_LINE_STYLES[(i + 1) % INK_LINE_STYLES.length] ?? "solid";
}
