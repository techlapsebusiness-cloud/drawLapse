import getStroke from "perfect-freehand";
import { scene } from "./scene";
import { toWorld } from "./camera";
import { DPR_MAX, GRID_HIDE_ZOOM } from "./types";
import type { Stroke } from "./types";

const GRID_SPACING = 48;

const STROKE_OPTS = {
  thinning: 0.62,
  smoothing: 0.42,
  streamline: 0.28,
  easing: (t: number) => t,
  start: { taper: 0, cap: true },
  end: { taper: 8, cap: true },
  simulatePressure: false,
} as const;

let paper: HTMLCanvasElement | null = null;
let wet: HTMLCanvasElement | null = null;
let paperCtx: CanvasRenderingContext2D | null = null;
let wetCtx: CanvasRenderingContext2D | null = null;
let viewWidth = 0;
let viewHeight = 0;
let dpr = 1;
let rafId = 0;
let running = false;
let cameraInitialized = false;

export function getViewportSize(): { width: number; height: number } {
  return { width: viewWidth, height: viewHeight };
}

export function startRenderer(
  paperCanvas: HTMLCanvasElement,
  wetCanvas: HTMLCanvasElement,
  viewport: HTMLElement,
): () => void {
  paper = paperCanvas;
  wet = wetCanvas;
  paperCtx = paperCanvas.getContext("2d");
  wetCtx = wetCanvas.getContext("2d", { desynchronized: true });
  if (!paperCtx || !wetCtx) {
    throw new Error("2D canvas context unavailable");
  }

  const resize = (): void => {
    const rect = viewport.getBoundingClientRect();
    resizeCanvases(rect.width, rect.height);
    scene.paperDirty = true;
    scene.wetDirty = true;
  };

  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(viewport);

  running = true;
  const loop = (): void => {
    if (!running) return;
    if (scene.paperDirty) {
      drawPaper();
      scene.paperDirty = false;
    }
    if (scene.wetDirty || scene.wetStroke) {
      drawWet();
      scene.wetDirty = false;
    }
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);

  return () => {
    running = false;
    cancelAnimationFrame(rafId);
    observer.disconnect();
    paper = null;
    wet = null;
    paperCtx = null;
    wetCtx = null;
  };
}

function resizeCanvases(cssWidth: number, cssHeight: number): void {
  viewWidth = cssWidth;
  viewHeight = cssHeight;
  dpr = Math.min(window.devicePixelRatio || 1, DPR_MAX);

  for (const canvas of [paper, wet]) {
    if (!canvas) continue;
    canvas.width = Math.max(1, Math.floor(cssWidth * dpr));
    canvas.height = Math.max(1, Math.floor(cssHeight * dpr));
  }

  if (!cameraInitialized && cssWidth > 0 && cssHeight > 0) {
    scene.camera.x = cssWidth / 2;
    scene.camera.y = cssHeight / 2;
    cameraInitialized = true;
  }
}

function applyWorldTransform(ctx: CanvasRenderingContext2D): void {
  const { camera } = scene;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.translate(camera.x, camera.y);
  ctx.scale(camera.scale, camera.scale);
}

function drawPaper(): void {
  const ctx = paperCtx;
  if (!ctx || !paper) return;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, paper.width, paper.height);
  ctx.fillStyle = "#f4f1ea";
  ctx.fillRect(0, 0, paper.width, paper.height);

  applyWorldTransform(ctx);
  drawGrid(ctx);
  for (const stroke of scene.strokes) {
    drawStroke(ctx, stroke);
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "#4a453c";
  ctx.fillText(`${scene.camera.scale.toFixed(2)}×`, 16, 22);
}

function drawWet(): void {
  const ctx = wetCtx;
  if (!ctx || !wet) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, wet.width, wet.height);
  const stroke = scene.wetStroke;
  if (!stroke) return;
  applyWorldTransform(ctx);
  drawStroke(ctx, stroke);
}

function drawGrid(ctx: CanvasRenderingContext2D): void {
  if (scene.camera.scale < GRID_HIDE_ZOOM) return;

  const topLeft = toWorld(0, 0);
  const bottomRight = toWorld(viewWidth, viewHeight);
  const startX = Math.floor(topLeft.x / GRID_SPACING) * GRID_SPACING;
  const startY = Math.floor(topLeft.y / GRID_SPACING) * GRID_SPACING;
  const radius = 1.15 / scene.camera.scale;

  ctx.fillStyle = "#c8c2b4";
  for (let x = startX; x <= bottomRight.x + GRID_SPACING; x += GRID_SPACING) {
    for (let y = startY; y <= bottomRight.y + GRID_SPACING; y += GRID_SPACING) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke): void {
  if (stroke.points.length === 0) return;

  const outline = getStroke(
    stroke.points.map((point) => [point.x, point.y, point.p]),
    { ...STROKE_OPTS, size: stroke.size },
  );
  if (outline.length < 2) {
    const only = stroke.points[0];
    if (!only) return;
    ctx.fillStyle = stroke.color;
    ctx.beginPath();
    ctx.arc(only.x, only.y, stroke.size / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.fillStyle = stroke.color;
  ctx.beginPath();
  const first = outline[0];
  if (!first) return;
  ctx.moveTo(first[0], first[1]);
  for (let i = 1; i < outline.length; i++) {
    const current = outline[i];
    const next = outline[(i + 1) % outline.length];
    if (!current || !next) continue;
    ctx.quadraticCurveTo(
      current[0],
      current[1],
      (current[0] + next[0]) / 2,
      (current[1] + next[1]) / 2,
    );
  }
  ctx.closePath();
  ctx.fill();
}
