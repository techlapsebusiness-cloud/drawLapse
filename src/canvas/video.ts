import { chipPaletteFor } from "./chip";
import { contentBox, type ExportLook } from "./export";
import { drawLive, paperMotion, type LiveView } from "./live";
import { FLOW_UNDERLAY, replayDuration } from "./motion";
import { applyView, drawItem, nodesById, replaceInkSwap } from "./render";
import type { Scene } from "./scene";
import { THEME_INK, THEME_PAPER } from "../ui/settings";

const FPS = 30;

function inkFor(theme: ExportLook["theme"]): Map<string, string> {
  const other = theme === "night" ? "paper" : "night";
  return new Map([[THEME_INK[other], THEME_INK[theme]]]);
}

/** One replay frame. Timing comes from `t`, the same clock `drawLive` uses on the canvas. */
export function paintReplayFrame(ctx: CanvasRenderingContext2D, scene: Scene, look: ExportLook, t: number, reduced: boolean): void {
  const box = contentBox(scene.items);
  if (!box) return;
  const worldW = box.maxX - box.minX;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = THEME_PAPER[look.theme];
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const prev = replaceInkSwap(inkFor(look.theme));
  try {
    applyView(ctx, { x: box.minX, y: box.minY, zoom: 1 }, ctx.canvas.width / worldW);
    const view: LiveView = { session: { kind: "replay", t0: 0 }, selectedEdge: null, reduced, now: t };
    const motion = paperMotion(scene.items, view);
    const nodes = nodesById(scene.items);
    const palette = chipPaletteFor(look.theme);
    for (const item of scene.items) {
      if (motion.hide.has(item.id)) continue;
      ctx.save();
      if (item.type === "edge" && motion.underlay.has(item.id)) ctx.globalAlpha = FLOW_UNDERLAY;
      drawItem(ctx, item, nodes, palette);
      ctx.restore();
    }
    drawLive(ctx, scene, t, view, palette);
  } finally {
    replaceInkSwap(prev);
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/** WebM of the replay. Each frame is `paintReplayFrame(..., t)` at a fixed interval. */
export async function sceneVideo(scene: Scene, look: ExportLook, reduced = false): Promise<Blob> {
  const box = contentBox(scene.items);
  if (!box) throw new Error("Nothing to export.");
  const duration = Math.max(400, replayDuration(scene.items));
  const worldW = box.maxX - box.minX;
  const worldH = box.maxY - box.minY;
  const scale = Math.min(1, 1280 / Math.max(worldW, worldH));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(worldW * scale));
  canvas.height = Math.max(1, Math.round(worldH * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  if (typeof canvas.captureStream !== "function" || typeof MediaRecorder === "undefined") {
    throw new Error("This browser cannot export video.");
  }
  const stream = canvas.captureStream(0);
  const track = stream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame?: () => void };
  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm";
  const recorder = new MediaRecorder(stream, { mimeType: mime });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
    recorder.onerror = () => reject(new Error("Video export failed."));
  });
  recorder.start();
  const frames = Math.max(1, Math.ceil((duration / 1000) * FPS));
  for (let i = 0; i <= frames; i++) {
    const t = Math.min(duration, (i / FPS) * 1000);
    paintReplayFrame(ctx, scene, look, t, reduced);
    track.requestFrame?.();
    await wait(1000 / FPS);
  }
  recorder.stop();
  stream.getTracks().forEach((entry) => entry.stop());
  return done;
}
