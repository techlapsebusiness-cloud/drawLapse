import { drawArchLive } from "./archLive";
import { arrowShapePath, connectorBbox, connectorPath } from "./connectors";
import { scheduleFrame } from "./frame";
import { rotationOf } from "./geom";
import { bboxIntersectsView } from "./camera";
import { flowRadius } from "./mark";
import { getLoopSeconds, quantizeFlowSpeed, quantizeHz, withLoop } from "./loop";
import {
  PATH_FOCUS_OFF_OPACITY,
  PATH_FOCUS_PARTICLE_SCALE,
  pathFocusMode,
  withPathFocusDraw,
} from "./pathFocus";
import { scene } from "./scene";
import { shapeCenter } from "./shapes";
import { isArchStamp } from "./stamps";
import { seedFromId } from "./theme";
import type { Shape, Vec2 } from "./types";

const LIVE_KEY = "ic-live";
const FLOW_SPEED = 86;
const PULSE_HZ = 0.55;
const PULSE_AMP = 0.06;

let playing = true;
let tabHidden = false;

export function readStoredLive(): boolean {
  try {
    const value = localStorage.getItem(LIVE_KEY);
    if (value === "0") return false;
    if (value === "1") return true;
  } catch {
    /* ignore */
  }
  return true;
}

export function persistLive(next: boolean): void {
  try {
    localStorage.setItem(LIVE_KEY, next ? "1" : "0");
  } catch {
    /* ignore */
  }
}

export function isLivePlaying(): boolean {
  return playing && !tabHidden;
}

export function setLivePlaying(next: boolean): void {
  playing = next;
  scheduleFrame();
}

export function bindLiveVisibility(): () => void {
  const sync = (): void => {
    tabHidden = document.hidden;
  };
  sync();
  document.addEventListener("visibilitychange", sync);
  return () => document.removeEventListener("visibilitychange", sync);
}

playing = readStoredLive();

export function polylineLength(pts: readonly Vec2[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (!a || !b) continue;
    len += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return len;
}

export function pointAlongPolyline(pts: readonly Vec2[], dist: number): Vec2 | null {
  if (pts.length < 2) return null;
  const total = polylineLength(pts);
  if (total < 1) return null;
  let remain = ((dist % total) + total) % total;
  // Snap the wrap boundary: a particle a hair short of the full length belongs at the
  // start, not pinned to the far end of an open path.
  if (total - remain < 1e-6) remain = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (!a || !b) continue;
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (seg < 1e-6) continue;
    if (remain <= seg || i === pts.length - 1) {
      const t = remain / seg;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    remain -= seg;
  }
  return pts[pts.length - 1] ?? null;
}

export function liveHasWork(): boolean {
  if (!isLivePlaying()) return false;
  if (scene.connectors.length > 0) return true;
  for (const shape of scene.shapes) {
    if (shape.kind === "arrow" || shape.kind === "stamp") return true;
  }
  return false;
}

function parseRgb(color: string): [number, number, number] | null {
  if (!color.startsWith("#")) return null;
  let hex = color.slice(1);
  if (hex.length === 3) {
    hex = hex
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (hex.length < 6) return null;
  const r = Number.parseInt(hex.slice(0, 2), 16);
  const g = Number.parseInt(hex.slice(2, 4), 16);
  const b = Number.parseInt(hex.slice(4, 6), 16);
  if (![r, g, b].every(Number.isFinite)) return null;
  return [r, g, b];
}

function withAlpha(color: string, alpha: number): string {
  const rgb = parseRgb(color);
  if (rgb) return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
  return color;
}

function pillCount(length: number, density = 1): number {
  const base = length < 48 ? 2 : length < 160 ? 3 : 4;
  return Math.max(1, Math.round(base * Math.max(0.25, density)));
}

function drawFlow(
  ctx: CanvasRenderingContext2D,
  pts: readonly Vec2[],
  color: string,
  size: number,
  tMs: number,
  scale = 1,
  flow?: { speed?: number; density?: number; reverse?: boolean },
): void {
  const len = polylineLength(pts);
  if (len < 16) return;
  const n = pillCount(len, flow?.density ?? 1);
  const spacing = len / n;
  const signed = FLOW_SPEED * (flow?.speed ?? 1) * (flow?.reverse ? -1 : 1);
  const speed = quantizeFlowSpeed(Math.abs(signed), spacing) * Math.sign(signed || 1);
  const offset = (tMs / 1000) * speed;
  const r = flowRadius(size) * scale;
  const alpha = scale;
  for (let i = 0; i < n; i++) {
    const p = pointAlongPolyline(pts, offset + i * spacing);
    if (!p) continue;
    ctx.beginPath();
    ctx.fillStyle = withAlpha(color, 0.2 * alpha);
    ctx.arc(p.x, p.y, r * 1.75, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = withAlpha(color, 0.92 * alpha);
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStampPulse(ctx: CanvasRenderingContext2D, shape: Shape, tMs: number): void {
  if (shape.kind !== "stamp") return;
  const c = shapeCenter(shape);
  if (shape.pulse?.enabled === false) return;
  const phase = ((seedFromId(shape.id) % 1000) / 1000) * Math.PI * 2;
  const hz = shape.pulse?.hz ?? PULSE_HZ;
  const wave = Math.sin((tMs / 1000) * quantizeHz(hz) * Math.PI * 2 + phase);
  const scale = 1 + PULSE_AMP * wave;
  const opacity = 0.2 + 0.08 * wave;
  const rx = shape.w * 0.62 * scale;
  const ry = shape.h * 0.62 * scale;
  ctx.save();
  const angle = rotationOf(shape);
  if (angle !== 0) {
    ctx.translate(c.x, c.y);
    ctx.rotate(angle);
    ctx.translate(-c.x, -c.y);
  }
  ctx.fillStyle = withAlpha(shape.color, opacity * 0.45);
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, rx * 1.18, ry * 1.18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = withAlpha(shape.color, opacity);
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawLive(
  ctx: CanvasRenderingContext2D,
  tMs: number,
  view?: readonly [number, number, number, number],
  opts?: { pathFocus?: boolean; loopSeconds?: number | null },
): void {
  const paint = (): void => {
    const visible = (bbox: readonly [number, number, number, number] | null): boolean =>
      !view || (bbox !== null && bboxIntersectsView(bbox, view));
    ctx.save();
    for (const connector of scene.connectors) {
      if (!visible(connectorBbox(connector))) continue;
      const pts = connectorPath(connector);
      if (!pts) continue;
      const mode = pathFocusMode("connector", connector.id);
      const scale = mode === "off" ? PATH_FOCUS_PARTICLE_SCALE : 1;
      drawFlow(ctx, pts, connector.color, connector.size, tMs, scale, connector.flow);
    }
    for (const shape of scene.shapes) {
      if (view && !bboxIntersectsView(shape.bbox, view)) continue;
      const mode = pathFocusMode("shape", shape.id);
      if (shape.kind === "arrow") {
        const pts = arrowShapePath(shape);
        const scale = mode === "off" ? PATH_FOCUS_PARTICLE_SCALE : 1;
        const flow = (): void => drawFlow(ctx, pts, shape.color, shape.size, tMs, scale);
        const angle = rotationOf(shape);
        if (angle !== 0) {
          const c = shapeCenter(shape);
          ctx.save();
          ctx.translate(c.x, c.y);
          ctx.rotate(angle);
          ctx.translate(-c.x, -c.y);
          flow();
          ctx.restore();
        } else {
          flow();
        }
      } else if (shape.kind === "stamp") {
        ctx.save();
        if (mode === "off") ctx.globalAlpha *= PATH_FOCUS_OFF_OPACITY;
        // A sketch stamp can end up carrying the arch style by restyling a selection;
        // fall back to the pulse rather than leaving it the only motionless element.
        if (shape.stampStyle === "arch" && isArchStamp(shape.stamp ?? "server")) {
          drawArchLive(ctx, shape, tMs);
        } else {
          drawStampPulse(ctx, shape, tMs);
        }
        ctx.restore();
      }
    }
    ctx.restore();
  };
  withLoop(opts?.loopSeconds ?? getLoopSeconds(), () => {
    withPathFocusDraw(opts?.pathFocus !== false, paint);
  });
}
