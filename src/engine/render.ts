import getStroke from "perfect-freehand";
import { getShapeById, markCameraChanged, markPaperDirty, scene } from "./scene";
import { bboxIntersectsView, clampZoom, toWorld, viewWorldAabb } from "./camera";
import { spatialQuery } from "./spatial";
import { connectorDrawOn, stepAlpha, stepVisible } from "./steps";
import { PATH_FOCUS_OFF_OPACITY, PATH_FOCUS_WASH, pathFocusMode, withPathFocusDraw } from "./pathFocus";
import { rotationOf } from "./geom";
import { shapeCenter } from "./recognize";
import {
  deleteHandlePos,
  editHandlePos,
  frameCorners,
  frameTopMid,
  isArrowLikeSelection,
  isConnectorSelection,
  rotateHandlePos,
  selectedBendHandle,
  selectedEndpointHandles,
  selectionFrame,
} from "./selection";
import { shapeLocalRect, strokeCenter } from "./shapes";
import { currentPaper, wantsRough, roughCanvas, sketchOptions, arrowPathD, beginRoughPaint, endRoughPaint, sketchEllipse, pruneDrawableCache } from "./roughDraw";
import { isPrintInkActive } from "./theme";
import {
  arrowLabelMaxWidth,
  drawLaidLines,
  layoutStyledText,
  resolveTextStyle,
  textPad,
  textWrapWidth,
} from "./text";
import { freehandInput } from "./ink";
import { penStrokeOptions, predictedTipPoints, pressureCurve } from "./pen";
import { lineStyleOf, polylineArcLength, styledInkPaths } from "./inkStyle";
import { drawArchCard, drawArchIcon } from "./archIcons";
import { arrowShapePath, connectorBbox, connectorMid, connectorPath, migrateRoute, pruneConnectorCache } from "./connectors";
import { isInteractHot, liveIdleMinMs, startFrameLoop } from "./frame";
import { resolveStampKind } from "./stamps";
import { getCachedImage } from "./images";
import { drawLaser, laserHasWork } from "./laser";
import { bindLiveVisibility, drawLive, liveHasWork } from "./live";
import { markFromStroke, strokeWeight } from "./mark";
import { DPR_MAX, GRID_HIDE_ZOOM, GRID_SPACING } from "./types";
import type { ArrowEnd, Camera, Connector, Point, Shape, StampKind, Stroke, TextStyle, Vec2 } from "./types";
import { useUI } from "../ui/store";

function polylineLength(points: readonly Point[]): number {
  return polylineArcLength(points);
}

let paper: HTMLCanvasElement | null = null;
let live: HTMLCanvasElement | null = null;
let wet: HTMLCanvasElement | null = null;
let paperCtx: CanvasRenderingContext2D | null = null;
let liveCtx: CanvasRenderingContext2D | null = null;
let wetCtx: CanvasRenderingContext2D | null = null;
let viewWidth = 0;
let viewHeight = 0;
let dpr = 1;
let running = false;
let cameraInitialized = false;
let liveNeedsClear = false;
let lastLivePaint = 0;

type StrokeOutline = { key: string; path: Path2D };
const strokeOutlineCache = new Map<string, StrokeOutline>();

function pruneStrokeOutlineCache(): void {
  if (strokeOutlineCache.size <= scene.strokes.length + 8) return;
  const keep = new Set(scene.strokes.map((s) => s.id));
  for (const id of strokeOutlineCache.keys()) {
    if (!keep.has(id)) strokeOutlineCache.delete(id);
  }
}

function wetOverlays(): boolean {
  return Boolean(scene.wetStroke || scene.draftShape || scene.draftBind || scene.marquee || scene.lasso);
}

export function getViewportSize(): { width: number; height: number } {
  return { width: viewWidth, height: viewHeight };
}

export function startRenderer(
  paperCanvas: HTMLCanvasElement,
  liveCanvas: HTMLCanvasElement,
  wetCanvas: HTMLCanvasElement,
  viewport: HTMLElement,
): () => void {
  paper = paperCanvas;
  live = liveCanvas;
  wet = wetCanvas;
  paperCtx = get2dContext(paperCanvas, false);
  liveCtx = get2dContext(liveCanvas, false);
  // desynchronized:true paints a black overlay on many Samsung/Android GPUs
  // (fold cover and inner screens included). Keep it for iPad/desktop only.
  wetCtx = get2dContext(wetCanvas, wantsDesynchronized());
  if (!paperCtx || !liveCtx || !wetCtx) {
    throw new Error("2D canvas context unavailable");
  }

  const resize = (): void => {
    const { width, height } = measureViewport(viewport);
    if (width < 8 || height < 8) return;
    resizeCanvases(width, height);
    markPaperDirty();
    scene.wetDirty = true;
  };

  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(viewport);
  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", resize);
  window.visualViewport?.addEventListener("resize", resize);

  const unbindLive = bindLiveVisibility();
  running = true;
  const stopLoop = startFrameLoop((now) => {
    if (!running) return false;
    if (scene.paperDirty) {
      drawPaper();
      scene.paperDirty = false;
    }
    const inking = Boolean(scene.wetStroke);
    const laser = laserHasWork();
    const animate = liveHasWork();
    if (!inking && (animate || laser)) {
      const paintLive =
        laser || isInteractHot(now) || now - lastLivePaint >= liveIdleMinMs();
      if (paintLive) {
        drawLiveLayer(now);
        lastLivePaint = now;
      }
    } else if (!inking) {
      drawLiveLayer(now);
    }
    if (scene.wetDirty || wetOverlays()) {
      drawWet();
      scene.wetDirty = false;
    }
    return animate || laser || wetOverlays();
  });

  return () => {
    running = false;
    stopLoop();
    unbindLive();
    observer.disconnect();
    window.removeEventListener("resize", resize);
    window.removeEventListener("orientationchange", resize);
    window.visualViewport?.removeEventListener("resize", resize);
    paper = null;
    live = null;
    wet = null;
    paperCtx = null;
    liveCtx = null;
    wetCtx = null;
  };
}

function wantsDesynchronized(): boolean {
  return !/Android/i.test(navigator.userAgent);
}

function get2dContext(
  canvas: HTMLCanvasElement,
  desynchronized: boolean,
): CanvasRenderingContext2D | null {
  if (desynchronized) {
    const lowLatency = canvas.getContext("2d", {
      desynchronized: true,
      alpha: true,
    });
    if (lowLatency) return lowLatency;
  }
  return canvas.getContext("2d", { alpha: true });
}

function measureViewport(el: HTMLElement): { width: number; height: number } {
  const rect = el.getBoundingClientRect();
  const visual = window.visualViewport;
  let width = rect.width || el.clientWidth;
  let height = rect.height || el.clientHeight;
  if (width < 8) width = visual?.width ?? window.innerWidth;
  if (height < 8) height = visual?.height ?? window.innerHeight;
  return { width, height };
}

function resizeCanvases(cssWidth: number, cssHeight: number): void {
  viewWidth = cssWidth;
  viewHeight = cssHeight;
  dpr = Math.min(window.devicePixelRatio || 1, DPR_MAX);

  for (const canvas of [paper, live, wet]) {
    if (!canvas) continue;
    const nextW = Math.max(1, Math.floor(cssWidth * dpr));
    const nextH = Math.max(1, Math.floor(cssHeight * dpr));
    if (canvas.width !== nextW) canvas.width = nextW;
    if (canvas.height !== nextH) canvas.height = nextH;
  }

  if (!cameraInitialized && cssWidth > 8 && cssHeight > 8) {
    cameraInitialized = true;
    const empty =
      scene.strokes.length === 0 && scene.shapes.length === 0 && scene.connectors.length === 0;
    if (empty) {
      scene.camera.x = cssWidth / 2;
      scene.camera.y = cssHeight / 2;
      const short = Math.min(cssWidth, cssHeight);
      if (short < 700) {
        scene.camera.scale = clampZoom(Math.min(1.6, Math.max(1.25, (0.45 * short) / 128)));
      }
      markCameraChanged();
    }
  }
}

function applyWorldTransform(ctx: CanvasRenderingContext2D): void {
  const { camera } = scene;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.translate(camera.x, camera.y);
  ctx.scale(camera.scale, camera.scale);
}

export type PaintSceneOpts = {
  camera: Camera;
  viewWidth: number;
  viewHeight: number;
  pixelRatio?: number;
  grid?: boolean;
  selection?: boolean;
  /** When false, skip path-focus dimming (page/video export). */
  pathFocus?: boolean;
};

/** Draw the scene in world space. Caller owns the canvas fill. */
export function paintScene(ctx: CanvasRenderingContext2D, opts: PaintSceneOpts): void {
  withPathFocusDraw(opts.pathFocus !== false, () => {
    const pixelRatio = opts.pixelRatio ?? 1;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.translate(opts.camera.x, opts.camera.y);
    ctx.scale(opts.camera.scale, opts.camera.scale);
    const view = viewWorldAabb(opts.viewWidth, opts.viewHeight, opts.camera);
    const visible = spatialQuery(view);
    beginRoughPaint(ctx);
    try {
      if (opts.grid) drawGrid(ctx, opts.camera, opts.viewWidth, opts.viewHeight);
      for (const shape of scene.shapes) {
        if (shape.kind !== "frame") continue;
        if (!visible.has(shape.id) && !bboxIntersectsView(shape.bbox, view)) continue;
        if (!stepVisible(shape)) continue;
        drawShape(ctx, shape);
      }
      for (const shape of scene.shapes) {
        if (shape.kind === "frame") continue;
        if (!visible.has(shape.id) && !bboxIntersectsView(shape.bbox, view)) continue;
        if (!stepVisible(shape)) continue;
        drawShape(ctx, shape);
      }
      for (const stroke of scene.strokes) {
        if (!visible.has(stroke.id) && !bboxIntersectsView(stroke.bbox, view)) continue;
        if (!stepVisible(stroke)) continue;
        drawStroke(ctx, stroke, true);
      }
      for (const connector of scene.connectors) {
        const box = connectorBbox(connector);
        if (box && !visible.has(connector.id) && !bboxIntersectsView(box, view)) continue;
        if (!stepVisible(connector)) continue;
        drawConnector(ctx, connector);
      }
      if (opts.selection) {
        const frame = selectionFrame(opts.camera.scale);
        if (frame) drawSelection(ctx, frame);
      }
    } finally {
      endRoughPaint();
      pruneStrokeOutlineCache();
      pruneConnectorCache();
      pruneDrawableCache(new Set([...scene.shapes.map((s) => s.id), ...scene.strokes.map((s) => s.id)]));
    }
  });
}

function drawLiveLayer(now: number): void {
  const ctx = liveCtx;
  if (!ctx || !live) return;
  const laser = laserHasWork();
  const animate = liveHasWork();
  if (!animate && !laser) {
    if (liveNeedsClear) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, live.width, live.height);
      liveNeedsClear = false;
    }
    return;
  }
  liveNeedsClear = true;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, live.width, live.height);
  applyWorldTransform(ctx);
  const view = viewWorldAabb(viewWidth, viewHeight, scene.camera);
  if (animate) drawLive(ctx, now, view);
  if (laser) drawLaser(ctx, now, scene.camera.scale);
}

function drawPaper(): void {
  const ctx = paperCtx;
  if (!ctx || !paper) return;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, paper.width, paper.height);
  ctx.fillStyle = currentPaper().paper;
  ctx.fillRect(0, 0, paper.width, paper.height);

  paintScene(ctx, {
    camera: scene.camera,
    viewWidth,
    viewHeight,
    pixelRatio: dpr,
    grid: useUI.getState().showGrid,
    selection: true,
  });

}

function drawWet(): void {
  const ctx = wetCtx;
  if (!ctx || !wet) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, wet.width, wet.height);
  applyWorldTransform(ctx);
  const stroke = scene.wetStroke;
  if (stroke) {
    drawStroke(ctx, stroke, false);
    const predicted = predictedTipPoints(stroke.points, scene.wetPredicted);
    if (predicted) {
      drawStroke(ctx, { ...stroke, id: `${stroke.id}:tip`, points: predicted }, false);
    }
    const tip = predicted?.[predicted.length - 1] ?? stroke.points[stroke.points.length - 1];
    if (tip) drawNibTip(ctx, tip, stroke.size, stroke.color);
  }
  if (scene.draftBind) drawDraftBind(ctx);
  if (scene.draftShape) drawShape(ctx, easedDraftArrow(scene.draftShape));
  if (scene.marquee) drawMarquee(ctx, scene.marquee);
  if (scene.lasso) drawLasso(ctx, scene.lasso);
}

function easedDraftArrow(shape: Shape): Shape {
  const bind = scene.draftBind;
  if (shape.kind !== "arrow" || !bind?.to || !bind.rawEnd || bind.toEnteredAt === undefined) {
    return shape;
  }
  const u = 1 - (1 - Math.min(1, Math.max(0, (performance.now() - bind.toEnteredAt) / 80))) ** 2;
  return {
    ...shape,
    x1: bind.rawEnd.x + (bind.to.point.x - bind.rawEnd.x) * u,
    y1: bind.rawEnd.y + (bind.to.point.y - bind.rawEnd.y) * u,
  };
}

function drawBindOutline(ctx: CanvasRenderingContext2D, shape: Shape): void {
  if (shape.kind === "circle") {
    ctx.beginPath();
    ctx.ellipse(shape.cx, shape.cy, Math.max(1, shape.rx), Math.max(1, shape.ry), 0, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }
  if (shape.kind === "polygon") {
    const first = shape.vertices[0];
    if (!first) return;
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < shape.vertices.length; i++) {
      const v = shape.vertices[i];
      if (v) ctx.lineTo(v.x, v.y);
    }
    ctx.closePath();
    ctx.stroke();
    return;
  }
  if (shape.kind === "arrow") return;
  ctx.strokeRect(shape.x, shape.y, shape.w, shape.h);
}

function drawDraftBind(ctx: CanvasRenderingContext2D): void {
  const bind = scene.draftBind;
  if (!bind) return;
  const color = scene.draftShape?.color ?? "#f0ece4";
  const scale = Math.max(0.2, scene.camera.scale);
  const drawn = new Set<string>();
  for (const end of [bind.from, bind.to]) {
    if (!end) continue;
    const shape = getShapeById(end.id);
    if (!shape || drawn.has(shape.id)) continue;
    drawn.add(shape.id);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.38;
    ctx.lineWidth = Math.max(2.2, shape.size + 2.4);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const angle = rotationOf(shape);
    if (angle !== 0) {
      const c = shapeCenter(shape);
      ctx.translate(c.x, c.y);
      ctx.rotate(angle);
      ctx.translate(-c.x, -c.y);
    }
    drawBindOutline(ctx, shape);
    ctx.restore();
  }
  for (const end of [bind.from, bind.to]) {
    if (!end) continue;
    const r = 4.6 / scale;
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.globalAlpha = 0.95;
    ctx.arc(end.point.x, end.point.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.7 / scale;
    ctx.arc(end.point.x, end.point.y, r * 1.85, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  width: number,
  height: number,
): void {
  if (camera.scale < GRID_HIDE_ZOOM) return;

  const topLeft = toWorld(0, 0, camera);
  const bottomRight = toWorld(width, height, camera);
  const startX = Math.floor(topLeft.x / GRID_SPACING) * GRID_SPACING;
  const startY = Math.floor(topLeft.y / GRID_SPACING) * GRID_SPACING;
  const radius = 1.15 / camera.scale;

  ctx.fillStyle = currentPaper().grid;
  for (let x = startX; x <= bottomRight.x + GRID_SPACING; x += GRID_SPACING) {
    for (let y = startY; y <= bottomRight.y + GRID_SPACING; y += GRID_SPACING) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Paint one committed stroke onto paper. Does not clear or redraw the rest of the scene. */
export function paintCommittedStroke(stroke: Stroke): void {
  const ctx = paperCtx;
  if (!ctx) return;
  ctx.save();
  applyWorldTransform(ctx);
  drawStroke(ctx, stroke, true);
  ctx.restore();
}

/** Drop the wet layer now, so it cannot clear a frame before the stroke is on paper. */
export function clearWetCanvas(): void {
  scene.wetDirty = false;
  const ctx = wetCtx;
  if (!ctx || !wet) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, wet.width, wet.height);
  ctx.restore();
}

export function drawStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  finished: boolean,
): void {
  if (stroke.points.length === 0) return;
  const mode = pathFocusMode("stroke", stroke.id);
  ctx.save();
  ctx.globalAlpha *= stepAlpha(stroke);
  if (stroke.highlighter) ctx.globalCompositeOperation = "multiply";
  if (mode === "off") ctx.globalAlpha *= PATH_FOCUS_OFF_OPACITY;
  const angle = rotationOf(stroke);
  if (angle !== 0) {
    const c = strokeCenter(stroke);
    ctx.translate(c.x, c.y);
    ctx.rotate(angle);
    ctx.translate(-c.x, -c.y);
  }
  drawStrokeRaw(ctx, stroke, finished);
  ctx.restore();
}

function drawInkDot(ctx: CanvasRenderingContext2D, stroke: Stroke, tip: Point): void {
  const press = pressureCurve(tip.p);
  const radius = Math.max(0.85, (stroke.size / 2) * (0.62 + 0.5 * press));
  ctx.fillStyle = stroke.color;
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function strokeOutlineKey(stroke: Stroke): string {
  const [a, b, c, d] = stroke.bbox;
  const tilt = useUI.getState().tiltShading ? 1 : 0;
  return `${stroke.size}|${stroke.color}|${lineStyleOf(stroke)}|${tilt}|${stroke.points.length}|${a.toFixed(1)}|${b.toFixed(1)}|${c.toFixed(1)}|${d.toFixed(1)}|${stroke.rotation ?? 0}`;
}

function outlineToPath(outline: number[][]): Path2D {
  const path = new Path2D();
  const first = outline[0];
  if (!first) return path;
  path.moveTo(first[0]!, first[1]!);
  for (let i = 1; i < outline.length; i++) {
    const current = outline[i];
    const next = outline[(i + 1) % outline.length];
    if (!current || !next) continue;
    path.quadraticCurveTo(
      current[0]!,
      current[1]!,
      (current[0]! + next[0]!) / 2,
      (current[1]! + next[1]!) / 2,
    );
  }
  path.closePath();
  return path;
}

function buildStrokePath(stroke: Stroke): Path2D | null {
  const styled = styledInkPaths(stroke);
  if (styled.kind === "dots") {
    if (styled.dots.length === 0) return null;
    const path = new Path2D();
    for (const dot of styled.dots) {
      path.moveTo(dot.x + dot.r, dot.y);
      path.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
    }
    return path;
  }
  const path = new Path2D();
  let added = 0;
  const n = styled.polylines.length;
  const tiltShading = useUI.getState().tiltShading;
  for (let i = 0; i < n; i++) {
    const poly = styled.polylines[i];
    if (!poly || poly.length < 2) continue;
    const len = polylineLength(poly);
    if (len < 0.5) continue;
    const taperStart = i === 0 && styled.firstTaper;
    const taperEnd = i === n - 1 && styled.lastTaper;
    const outline = getStroke(freehandInput(poly, tiltShading), penStrokeOptions(stroke.size, len, taperStart, taperEnd));
    if (outline.length < 3) continue;
    path.addPath(outlineToPath(outline));
    added += 1;
  }
  return added > 0 ? path : null;
}

function drawStrokeRaw(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  finished: boolean,
): void {
  if (stroke.points.length === 0) return;

  const source = stroke.points;
  const tip = source[source.length - 1] ?? source[0];
  if (!tip) return;
  const length = polylineLength(source);
  if (source.length === 1 || length < Math.max(1.25, stroke.size * 0.45)) {
    drawInkDot(ctx, stroke, tip);
    return;
  }

  if (finished) {
    const key = strokeOutlineKey(stroke);
    const hit = strokeOutlineCache.get(stroke.id);
    if (hit && hit.key === key) {
      ctx.fillStyle = stroke.color;
      ctx.fill(hit.path);
      return;
    }
    const path = buildStrokePath(stroke);
    if (!path) {
      drawInkDot(ctx, stroke, tip);
      return;
    }
    strokeOutlineCache.set(stroke.id, { key, path });
    ctx.fillStyle = stroke.color;
    ctx.fill(path);
    return;
  }

  if (lineStyleOf(stroke) !== "solid") {
    drawStyledWet(ctx, stroke);
    return;
  }

  const path = buildStrokePath(stroke);
  if (!path) {
    drawInkDot(ctx, stroke, tip);
    return;
  }
  ctx.fillStyle = stroke.color;
  ctx.fill(path);
}

function strokeCenterline(ctx: CanvasRenderingContext2D, points: readonly Point[]): void {
  const first = points[0];
  if (!first || points.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    if (p) ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
}

function drawStyledWet(ctx: CanvasRenderingContext2D, stroke: Stroke): void {
  const styled = styledInkPaths(stroke);
  ctx.save();
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineWidth = Math.max(1, stroke.size);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  if (styled.kind === "dots") {
    for (const dot of styled.dots) {
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  for (const poly of styled.polylines) {
    if (poly) strokeCenterline(ctx, poly);
  }
  ctx.restore();
}

function drawNibTip(ctx: CanvasRenderingContext2D, tip: Point, size: number, color: string): void {
  const altitude = tip.alt ?? Math.PI / 2;
  const azimuth = tip.az ?? 0;
  const rx = (size / 2) * (0.42 + 0.58 * tip.p);
  const ry = rx * (0.26 + 0.74 * Math.sin(Math.max(0, Math.min(Math.PI / 2, altitude))));
  ctx.save();
  ctx.fillStyle = color;
  ctx.translate(tip.x, tip.y);
  ctx.rotate(azimuth);
  ctx.beginPath();
  ctx.ellipse(0, 0, Math.max(0.6, rx), Math.max(0.45, ry), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function strokeStyle(ctx: CanvasRenderingContext2D, color: string, size: number): void {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.4, size * 0.55);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
}

function hexTint(color: string, alpha: number): string {
  const hex = color.replace("#", "");
  if (hex.length < 6) return `rgba(42, 38, 32, ${alpha})`;
  const r = Number.parseInt(hex.slice(0, 2), 16);
  const g = Number.parseInt(hex.slice(2, 4), 16);
  const b = Number.parseInt(hex.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function fillForShape(shape: Shape): string | null {
  if (shape.kind === "note") return "rgba(245, 214, 120, 0.94)";
  if (shape.kind === "frame") {
    return isPrintInkActive() ? "rgba(30, 30, 30, 0.08)" : "rgba(105, 101, 219, 0.06)";
  }
  if (shape.fill === "solid") return shape.fillColor ?? shape.color;
  if (shape.fill !== "tint") return null;
  return hexTint(shape.fillColor ?? shape.color, 0.14);
}

function drawFocusWash(ctx: CanvasRenderingContext2D, shape: Shape): void {
  const rect = shapeLocalRect(shape);
  ctx.fillStyle = PATH_FOCUS_WASH;
  ctx.fillRect(rect.cx - rect.w / 2, rect.cy - rect.h / 2, rect.w, rect.h);
}

function drawShape(ctx: CanvasRenderingContext2D, shape: Shape): void {
  const mode = pathFocusMode("shape", shape.id);
  ctx.save();
  ctx.globalAlpha *= stepAlpha(shape);
  if (mode === "off") ctx.globalAlpha *= PATH_FOCUS_OFF_OPACITY;
  const angle = rotationOf(shape);
  if (angle !== 0) {
    const c = shapeCenter(shape);
    ctx.translate(c.x, c.y);
    ctx.rotate(angle);
    ctx.translate(-c.x, -c.y);
  }
  if (mode === "on") drawFocusWash(ctx, shape);
  drawShapeRaw(ctx, shape);
  ctx.restore();
}

function drawShapeRaw(ctx: CanvasRenderingContext2D, shape: Shape): void {
  strokeStyle(ctx, shape.color, shape.size);
  const fill = fillForShape(shape);
  const sketch =
    wantsRough() &&
    shape.kind !== "image" &&
    shape.kind !== "text" &&
    !(shape.kind === "stamp" && shape.stampStyle === "arch");
  const hatch = shape.fillHatch === "hachure" || shape.fillHatch === "cross-hatch" ? shape.fillHatch : "solid";
  if (sketch && shape.kind === "circle") {
    sketchEllipse(
      ctx,
      shape.id,
      shape.cx,
      shape.cy,
      Math.max(2, shape.rx * 2),
      Math.max(2, shape.ry * 2),
      sketchOptions(shape.id, shape.color, shape.size, fill, false, undefined, hatch),
    );
    drawShapeLabel(ctx, shape);
    return;
  }
  if (shape.kind === "circle") {
    ctx.beginPath();
    ctx.ellipse(shape.cx, shape.cy, Math.max(1, shape.rx), Math.max(1, shape.ry), 0, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.stroke();
    drawShapeLabel(ctx, shape);
    return;
  }
  if (shape.kind === "arrow") {
    const control =
      migrateRoute(shape.route) === "curve"
        ? (shape.bend ?? { x: (shape.x0 + shape.x1) / 2, y: (shape.y0 + shape.y1) / 2 })
        : undefined;
    drawArrowPath(ctx, arrowShapePath(shape), {
      color: shape.color,
      size: shape.size,
      text: shape.text,
      textStyle: shape.textStyle,
      hostId: shape.id,
      dashed: false,
      startArrow: "none",
      endArrow: "arrow",
      curveControl: control,
    });
    return;
  }
  if (shape.kind === "image") {
    const img = shape.src ? getCachedImage(shape.src, markPaperDirty) : null;
    if (img) {
      ctx.drawImage(img, shape.x, shape.y, shape.w, shape.h);
    } else {
      ctx.fillStyle = currentPaper().pressed;
      ctx.fillRect(shape.x, shape.y, shape.w, shape.h);
      ctx.strokeRect(shape.x, shape.y, shape.w, shape.h);
    }
    return;
  }
  if (shape.kind === "text") {
    drawShapeLabel(ctx, shape);
    return;
  }
  if (shape.kind === "stamp" && shape.stampStyle === "arch") {
    drawArchCard(ctx, shape, fill, scene.editingId === shape.id);
    return;
  }
  if (shape.kind === "note" || shape.kind === "frame" || shape.kind === "rect" || shape.kind === "stamp") {
    if (sketch) {
      roughCanvas(ctx).rectangle(
        shape.x,
        shape.y,
        shape.w,
        shape.h,
        sketchOptions(shape.id, shape.color, shape.size, fill, shape.kind === "frame"),
      );
    } else {
      if (shape.kind === "frame") ctx.setLineDash([10, 6]);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fillRect(shape.x, shape.y, shape.w, shape.h);
      }
      ctx.strokeRect(shape.x, shape.y, shape.w, shape.h);
      ctx.setLineDash([]);
    }
    if (shape.kind === "stamp" && shape.stamp) drawStampIcon(ctx, shape.stamp, shape);
    drawShapeLabel(ctx, shape);
    return;
  }
  if (shape.kind === "polygon") {
    const verts = shape.vertices;
    const first = verts[0];
    if (!first) return;
    if (sketch) {
      roughCanvas(ctx).polygon(
        verts.map((v) => [v.x, v.y]),
        sketchOptions(shape.id, shape.color, shape.size, fill),
      );
    } else {
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < verts.length; i++) {
        const v = verts[i];
        if (v) ctx.lineTo(v.x, v.y);
      }
      ctx.closePath();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      ctx.stroke();
    }
    drawShapeLabel(ctx, shape);
    return;
  }
  if (shape.kind === "cylinder") {
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fillRect(shape.x, shape.y, shape.w, shape.h);
    }
    drawCylinder(ctx, shape);
    drawShapeLabel(ctx, shape);
  }
}

function drawShapeLabel(ctx: CanvasRenderingContext2D, shape: Shape): void {
  if (scene.editingId === shape.id) return;
  const local = shapeLocalRect(shape);
  const title = shape.kind === "frame" ? (shape.text?.trim() || "Frame") : shape.text;
  if (!title) return;
  const style = resolveTextStyle(shape);
  const pad = textPad(shape);
  const wrapW =
    shape.kind === "text"
      ? textWrapWidth(shape)
      : style.align === "left"
        ? Math.max(24, local.w - 20)
        : Math.max(24, local.w * 0.78);
  const layout = layoutStyledText(title, wrapW, style.fontCss, style.list);
  const leftPad = shape.kind === "text" ? pad.x / 2 : 10;
  const left = local.cx - local.w / 2 + leftPad;
  const right = local.cx + local.w / 2 - leftPad;
  let y: number;
  if (shape.kind === "note" || shape.kind === "frame" || shape.kind === "text") {
    y = local.cy - local.h / 2 + 12 + style.fontSize * 0.4;
  } else if (shape.kind === "stamp") {
    y = local.cy + local.h / 2 - layout.h + layout.lineH / 2 - 4;
  } else {
    y = local.cy - ((layout.lines.length - 1) * layout.lineH) / 2;
  }
  drawLaidLines(ctx, layout.lines, y, layout.lineH, style, { left, mid: local.cx, right });
}

function drawStampIcon(
  ctx: CanvasRenderingContext2D,
  stamp: StampKind,
  shape: Shape & { x: number; y: number; w: number; h: number },
): void {
  const kind = resolveStampKind(stamp, "hex");
  const cx = shape.x + shape.w / 2;
  const cy = shape.y + shape.h / 2 - (shape.text ? 8 : 0);
  const s = Math.min(shape.w, shape.h) * 0.32;
  ctx.save();
  strokeStyle(ctx, shape.color, shape.size);
  ctx.beginPath();
  if (kind === "db") {
    ctx.ellipse(cx, cy - s * 0.7, s, s * 0.38, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy + s * 0.7, s, s * 0.38, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - s, cy - s * 0.7);
    ctx.lineTo(cx - s, cy + s * 0.7);
    ctx.moveTo(cx + s, cy - s * 0.7);
    ctx.lineTo(cx + s, cy + s * 0.7);
    ctx.stroke();
  } else if (kind === "queue") {
    for (let i = -1; i <= 1; i++) {
      ctx.strokeRect(cx - s + i * 8, cy - s * 0.7, s * 1.4, s * 1.4);
    }
  } else if (kind === "person") {
    ctx.arc(cx, cy - s * 0.55, s * 0.38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy + s * 0.95, s * 0.85, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (kind === "cloud") {
    ctx.arc(cx - s * 0.45, cy + s * 0.1, s * 0.45, 0, Math.PI * 2);
    ctx.arc(cx + s * 0.35, cy + s * 0.15, s * 0.4, 0, Math.PI * 2);
    ctx.arc(cx, cy - s * 0.2, s * 0.55, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === "hex") {
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx + s * 0.86, cy - s * 0.5);
    ctx.lineTo(cx + s * 0.86, cy + s * 0.5);
    ctx.lineTo(cx, cy + s);
    ctx.lineTo(cx - s * 0.86, cy + s * 0.5);
    ctx.lineTo(cx - s * 0.86, cy - s * 0.5);
    ctx.closePath();
    ctx.stroke();
  } else {
    ctx.restore();
    drawArchIcon(ctx, kind, cx, cy, s);
    return;
  }
  ctx.restore();
}

function drawCylinder(ctx: CanvasRenderingContext2D, shape: Shape & { kind: "cylinder" }): void {
  const { x, y, w, h } = shape;
  if (wantsRough()) {
    const rc = roughCanvas(ctx);
    const stroke = sketchOptions(shape.id, shape.color, shape.size, fillForShape(shape));
    const line = { ...stroke, fill: undefined };
    if (h >= w) {
      const rx = w / 2;
      const ry = Math.min(w * 0.22, h * 0.18);
      const cx = x + rx;
      const top = y + ry;
      const bot = y + h - ry;
      rc.ellipse(cx, top, w, ry * 2, stroke);
      rc.ellipse(cx, bot, w, ry * 2, line);
      rc.line(x, top, x, bot, line);
      rc.line(x + w, top, x + w, bot, line);
    } else {
      const ry = h / 2;
      const rx = Math.min(h * 0.22, w * 0.18);
      const cy = y + ry;
      const left = x + rx;
      const right = x + w - rx;
      rc.ellipse(left, cy, rx * 2, h, stroke);
      rc.ellipse(right, cy, rx * 2, h, line);
      rc.line(left, y, right, y, line);
      rc.line(left, y + h, right, y + h, line);
    }
    return;
  }
  if (h >= w) {
    const rx = w / 2;
    const ry = Math.min(w * 0.22, h * 0.18);
    const cx = x + rx;
    const top = y + ry;
    const bot = y + h - ry;
    ctx.beginPath();
    ctx.ellipse(cx, top, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, bot, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bot);
    ctx.moveTo(x + w, top);
    ctx.lineTo(x + w, bot);
    ctx.stroke();
    return;
  }
  const ry = h / 2;
  const rx = Math.min(h * 0.22, w * 0.18);
  const cy = y + ry;
  const left = x + rx;
  const right = x + w - rx;
  ctx.beginPath();
  ctx.ellipse(left, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(right, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(right, y);
  ctx.moveTo(left, y + h);
  ctx.lineTo(right, y + h);
  ctx.stroke();
}

function headDirFrom(points: readonly Vec2[], tipIndex: number, fallback: Vec2): Vec2 {
  const tip = points[tipIndex];
  if (!tip) return fallback;
  const step = tipIndex === 0 ? 1 : -1;
  let i = tipIndex + step;
  while (points[i]) {
    const p = points[i]!;
    if (Math.hypot(tip.x - p.x, tip.y - p.y) >= 12) return p;
    i += step;
  }
  return fallback;
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  tip: Vec2,
  from: Vec2,
  size: number,
): void {
  const dx = tip.x - from.x;
  const dy = tip.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return;
  const head = markFromStroke(size);
  const wing = head * 0.52;
  const ux = dx / len;
  const uy = dy / len;
  const baseX = tip.x - ux * head;
  const baseY = tip.y - uy * head;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(baseX - uy * wing, baseY + ux * wing);
  ctx.lineTo(baseX + uy * wing, baseY - ux * wing);
  ctx.closePath();
  ctx.fill();
}

function drawArrowPath(
  ctx: CanvasRenderingContext2D,
  points: Vec2[],
  opts: {
    color: string;
    size: number;
    text?: string;
    textStyle?: TextStyle;
    hostId?: string;
    dashed?: boolean;
    startArrow?: ArrowEnd;
    endArrow?: ArrowEnd;
    curveControl?: Vec2;
  },
): void {
  if (points.length < 2) return;
  const start = points[0]!;
  const end = points[points.length - 1]!;
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    len += Math.hypot(b.x - a.x, b.y - a.y);
  }
  if (len < 8) return;

  strokeStyle(ctx, opts.color, opts.size);
  ctx.lineWidth = strokeWeight(opts.size);
  const mid = connectorMid(points);
  const editing = opts.hostId !== undefined && scene.editingId === opts.hostId;
  const label = opts.text?.trim() ?? "";
  const style = resolveTextStyle({
    id: opts.hostId ?? "",
    color: opts.color,
    size: opts.size,
    text: opts.text,
    textStyle: opts.textStyle,
  });
  let boxW = 0;
  let boxH = 0;
  const layout =
    label && !editing
      ? layoutStyledText(label, arrowLabelMaxWidth(len), style.fontCss, style.list)
      : layoutStyledText("", 72, style.fontCss, "none");
  if (label && !editing) {
    boxW = layout.w + 16;
    boxH = layout.h + 8;
  }

  if (wantsRough()) {
    const d = arrowPathD(points, opts.curveControl);
    if (d) {
      roughCanvas(ctx).path(
        d,
        sketchOptions(
          opts.hostId ?? "arrow",
          opts.color,
          opts.size,
          null,
          opts.dashed,
          strokeWeight(opts.size),
        ),
      );
    }
  } else {
    if (opts.dashed) ctx.setLineDash([10, 7]);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    if (opts.curveControl) {
      ctx.quadraticCurveTo(opts.curveControl.x, opts.curveControl.y, end.x, end.y);
    } else {
      for (let i = 1; i < points.length; i++) {
        const p = points[i]!;
        ctx.lineTo(p.x, p.y);
      }
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (opts.endArrow !== "none") {
    const prev = opts.curveControl ?? headDirFrom(points, points.length - 1, start);
    drawArrowHead(ctx, end, prev, opts.size);
  }
  if (opts.startArrow === "arrow") {
    const next = opts.curveControl ?? headDirFrom(points, 0, end);
    drawArrowHead(ctx, start, next, opts.size);
  }

  if (!label || editing) return;
  ctx.save();
  ctx.fillStyle = currentPaper().paper;
  const x = mid.x - boxW / 2;
  const y = mid.y - boxH / 2;
  const r = Math.min(6, boxH / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + boxW - r, y);
  ctx.quadraticCurveTo(x + boxW, y, x + boxW, y + r);
  ctx.lineTo(x + boxW, y + boxH - r);
  ctx.quadraticCurveTo(x + boxW, y + boxH, x + boxW - r, y + boxH);
  ctx.lineTo(x + r, y + boxH);
  ctx.quadraticCurveTo(x, y + boxH, x, y + boxH - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.fill();
  const ty = mid.y - ((layout.lines.length - 1) * layout.lineH) / 2;
  drawLaidLines(ctx, layout.lines, ty, layout.lineH, style, {
    left: x + 8,
    mid: mid.x,
    right: x + boxW - 8,
  });
  ctx.restore();
}

function drawBendHandle(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
  const s = 5.5 / scale;
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.lineTo(x + s, y);
  ctx.lineTo(x, y + s);
  ctx.lineTo(x - s, y);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#6965db";
  ctx.lineWidth = 1.6 / scale;
  ctx.fill();
  ctx.stroke();
}

function drawSelection(
  ctx: CanvasRenderingContext2D,
  frame: { cx: number; cy: number; w: number; h: number; angle: number },
): void {
  const scale = scene.camera.scale;
  const hs = 7 / scale;
  const corners = frameCorners(frame);
  const top = frameTopMid(frame);
  const rot = rotateHandlePos(frame, scale);
  const arrowLike = isArrowLikeSelection();
  const connectorOnly = isConnectorSelection();

  ctx.save();
  ctx.strokeStyle = "#6965db";
  ctx.fillStyle = "#ffffff";
  ctx.lineWidth = 1.5 / scale;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  if (!connectorOnly) {
    ctx.beginPath();
    const first = corners[0];
    if (!first) {
      ctx.restore();
      return;
    }
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < corners.length; i++) {
      const p = corners[i];
      if (p) ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.stroke();

    for (const corner of corners) {
      ctx.fillRect(corner.x - hs / 2, corner.y - hs / 2, hs, hs);
      ctx.strokeRect(corner.x - hs / 2, corner.y - hs / 2, hs, hs);
    }
    const mids = [
      { x: (corners[0]!.x + corners[1]!.x) / 2, y: (corners[0]!.y + corners[1]!.y) / 2 },
      { x: (corners[1]!.x + corners[2]!.x) / 2, y: (corners[1]!.y + corners[2]!.y) / 2 },
      { x: (corners[2]!.x + corners[3]!.x) / 2, y: (corners[2]!.y + corners[3]!.y) / 2 },
      { x: (corners[3]!.x + corners[0]!.x) / 2, y: (corners[3]!.y + corners[0]!.y) / 2 },
    ];
    const ms = hs * 0.85;
    for (const mid of mids) {
      ctx.fillRect(mid.x - ms / 2, mid.y - ms / 2, ms, ms);
      ctx.strokeRect(mid.x - ms / 2, mid.y - ms / 2, ms, ms);
    }
  }

  if (!arrowLike) {
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(rot.x, rot.y);
    ctx.stroke();
    const rs = 5 / scale;
    ctx.beginPath();
    ctx.arc(rot.x, rot.y, rs, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  const del = deleteHandlePos(frame, scale);
  const edit = editHandlePos(frame, scale);
  const dr = 11 / scale;
  const drawAction = (x: number, y: number, stroke: string, drawIcon: () => void, filled: boolean): void => {
    ctx.beginPath();
    ctx.arc(x, y, dr, 0, Math.PI * 2);
    ctx.fillStyle = filled ? stroke : "#ffffff";
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6 / scale;
    ctx.fill();
    ctx.stroke();
    drawIcon();
  };
  drawAction(
    edit.x,
    edit.y,
    "#6965db",
    () => drawEditIcon(ctx, edit.x, edit.y, scale, useUI.getState().selectionEditOpen ? "#ffffff" : "#6965db"),
    useUI.getState().selectionEditOpen,
  );
  drawAction(del.x, del.y, "#c0392b", () => drawTrashIcon(ctx, del.x, del.y, scale), false);

  const hint = scene.rotateHint;
  if (hint) {
    const label = `${hint.degrees}°`;
    const fontPx = 12 / scale;
    ctx.font = `600 ${fontPx}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const tw = ctx.measureText(label).width;
    const padX = 6 / scale;
    const padY = 4 / scale;
    const lx = hint.x;
    const ly = hint.y - 18 / scale;
    ctx.fillStyle = "#6965db";
    const bw = tw + padX * 2;
    const bh = fontPx + padY * 2;
    ctx.beginPath();
    const r = 4 / scale;
    const x0 = lx - bw / 2;
    const y0 = ly - bh / 2;
    ctx.moveTo(x0 + r, y0);
    ctx.lineTo(x0 + bw - r, y0);
    ctx.quadraticCurveTo(x0 + bw, y0, x0 + bw, y0 + r);
    ctx.lineTo(x0 + bw, y0 + bh - r);
    ctx.quadraticCurveTo(x0 + bw, y0 + bh, x0 + bw - r, y0 + bh);
    ctx.lineTo(x0 + r, y0 + bh);
    ctx.quadraticCurveTo(x0, y0 + bh, x0, y0 + bh - r);
    ctx.lineTo(x0, y0 + r);
    ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, lx, ly);
  }

  const bend = selectedBendHandle();
  if (bend) drawBendHandle(ctx, bend.x, bend.y, scale);
  const ends = selectedEndpointHandles();
  if (ends) {
    drawBendHandle(ctx, ends.from.x, ends.from.y, scale);
    drawBendHandle(ctx, ends.to.x, ends.to.y, scale);
  }
  ctx.restore();
}

function drawEditIcon(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, color: string): void {
  const u = 1 / scale;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.55 * u;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - 3.6 * u, y + 4.2 * u);
  ctx.lineTo(x - 4.2 * u, y + 1.2 * u);
  ctx.lineTo(x + 2.4 * u, y - 5.4 * u);
  ctx.lineTo(x + 5.4 * u, y - 2.4 * u);
  ctx.lineTo(x - 1.2 * u, y + 4.2 * u);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 0.6 * u, y - 3.6 * u);
  ctx.lineTo(x + 3.6 * u, y - 0.6 * u);
  ctx.stroke();
  ctx.restore();
}

function drawTrashIcon(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
  const u = 1 / scale;
  ctx.save();
  ctx.strokeStyle = "#c0392b";
  ctx.lineWidth = 1.55 * u;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - 4.2 * u, y - 2.2 * u);
  ctx.lineTo(x + 4.2 * u, y - 2.2 * u);
  ctx.moveTo(x - 1.5 * u, y - 3.8 * u);
  ctx.lineTo(x + 1.5 * u, y - 3.8 * u);
  ctx.moveTo(x - 3.1 * u, y - 2.2 * u);
  ctx.lineTo(x - 2.4 * u, y + 4.6 * u);
  ctx.quadraticCurveTo(x - 2.2 * u, y + 5.4 * u, x - 1.3 * u, y + 5.4 * u);
  ctx.lineTo(x + 1.3 * u, y + 5.4 * u);
  ctx.quadraticCurveTo(x + 2.2 * u, y + 5.4 * u, x + 2.4 * u, y + 4.6 * u);
  ctx.lineTo(x + 3.1 * u, y - 2.2 * u);
  ctx.moveTo(x - 0.7 * u, y - 0.4 * u);
  ctx.lineTo(x - 0.4 * u, y + 3.6 * u);
  ctx.moveTo(x + 0.7 * u, y - 0.4 * u);
  ctx.lineTo(x + 0.4 * u, y + 3.6 * u);
  ctx.stroke();
  ctx.restore();
}

function drawMarquee(
  ctx: CanvasRenderingContext2D,
  box: { x: number; y: number; w: number; h: number },
): void {
  ctx.save();
  ctx.fillStyle = "rgba(76, 110, 245, 0.12)";
  ctx.strokeStyle = "#4c6ef5";
  ctx.lineWidth = 1.15 / scene.camera.scale;
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.strokeRect(box.x, box.y, box.w, box.h);
  ctx.restore();
}

function drawLasso(ctx: CanvasRenderingContext2D, points: { x: number; y: number }[]): void {
  const first = points[0];
  if (!first) return;
  const scale = scene.camera.scale;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    if (p) ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.fillStyle = "rgba(105, 101, 219, 0.12)";
  ctx.strokeStyle = "#6965db";
  ctx.lineWidth = 1.15 / scale;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.setLineDash([6 / scale, 4 / scale]);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function trimPolyline(pts: readonly Vec2[], t: number): Vec2[] {
  if (t >= 0.999 || pts.length < 2) return [...pts];
  if (t <= 0) return pts[0] ? [pts[0]] : [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (!a || !b) continue;
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  const target = total * t;
  const out: Vec2[] = [];
  let acc = 0;
  out.push(pts[0]!);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (acc + seg >= target) {
      const u = seg < 1e-6 ? 1 : (target - acc) / seg;
      out.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
      return out;
    }
    out.push(b);
    acc += seg;
  }
  return out;
}

function drawConnector(ctx: CanvasRenderingContext2D, connector: Connector): void {
  const raw = connectorPath(connector);
  if (!raw) return;
  const pts = trimPolyline(raw, connectorDrawOn(connector));
  if (pts.length < 2) return;
  const mode = pathFocusMode("connector", connector.id);
  ctx.save();
  ctx.globalAlpha *= stepAlpha(connector);
  if (mode === "off") ctx.globalAlpha *= PATH_FOCUS_OFF_OPACITY;
  const start = pts[0];
  const end = pts[pts.length - 1];
  const control =
    migrateRoute(connector.route) === "curve" && start && end
      ? (connector.bend ?? { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 })
      : undefined;
  drawArrowPath(ctx, pts, {
    color: connector.color,
    size: connector.size,
    text: connector.text,
    textStyle: connector.textStyle,
    hostId: connector.id,
    dashed: connector.dashed,
    startArrow: connector.startArrow ?? "none",
    endArrow: connector.endArrow ?? "arrow",
    curveControl: control,
  });
  ctx.restore();
}
