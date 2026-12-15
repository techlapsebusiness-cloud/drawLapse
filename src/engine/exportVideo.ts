import { Muxer, ArrayBufferTarget } from "mp4-muxer";
import { exportBackgroundFill, exportBounds, withPrintInk, type PageBackground, type PageSource, type WorldBox } from "./export";
import { fillNeedsPrintInk } from "./theme";
import { preloadSceneImages } from "./images";
import { currentTier } from "../license";
import { drawLive } from "./live";
import { getDocName } from "./persist";
import { paintScene } from "./render";
import { scene } from "./scene";
import { connectorBbox } from "./connectors";
import { maxStep, stepVisible } from "./steps";
import type { Camera } from "./types";

export type VideoSizeId = "720p" | "1080p" | "square";
export type VideoDuration = 4 | 6 | 8;

export type VideoExportSettings = {
  source: PageSource;
  durationSec: VideoDuration;
  size: VideoSizeId;
  background: PageBackground;
  /** Draw the live layer. Off exports a still frame of the diagram at full quality. */
  motion: boolean;
  /** 0.5 = slower, 2 = faster. Loop length stays `durationSec`. */
  motionScale?: number;
  watermark?: boolean;
};

export type VideoProgress = {
  frame: number;
  total: number;
};

export const VIDEO_FPS = 30;

export const VIDEO_SIZES: Record<VideoSizeId, { w: number; h: number; label: string }> = {
  "720p": { w: 1280, h: 720, label: "1280 × 720" },
  "1080p": { w: 1920, h: 1080, label: "1920 × 1080" },
  square: { w: 1080, h: 1080, label: "1080 × 1080" },
};

export const DEFAULT_VIDEO: VideoExportSettings = {
  source: "drawing",
  durationSec: 6,
  size: "1080p",
  background: "theme",
  motion: true,
  motionScale: 1,
  watermark: true,
};

export function clampVideoSettings(
  settings: VideoExportSettings,
  pro: boolean,
): VideoExportSettings {
  if (pro) return { ...settings, watermark: false };
  return { ...settings, durationSec: 4, size: "720p", watermark: true };
}

export function sceneHasLiveMotion(): boolean {
  if (scene.connectors.length > 0) return true;
  return scene.shapes.some((shape) => shape.kind === "arrow" || shape.kind === "stamp");
}

export function videoFrameCount(settings: VideoExportSettings): number {
  return settings.durationSec * VIDEO_FPS;
}

function even(n: number): number {
  return Math.max(2, n - (n % 2));
}

function outputSize(settings: VideoExportSettings): { w: number; h: number } {
  const size = VIDEO_SIZES[settings.size];
  return { w: even(size.w), h: even(size.h) };
}

function stepBounds(at: number): WorldBox | null {
  if (maxStep() <= 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const add = (box: readonly [number, number, number, number] | null): void => {
    if (!box) return;
    minX = Math.min(minX, box[0]);
    minY = Math.min(minY, box[1]);
    maxX = Math.max(maxX, box[2]);
    maxY = Math.max(maxY, box[3]);
  };
  for (const shape of scene.shapes) if (stepVisible(shape, at)) add(shape.bbox);
  for (const stroke of scene.strokes) if (stepVisible(stroke, at)) add(stroke.bbox);
  for (const connector of scene.connectors) if (stepVisible(connector, at)) add(connectorBbox(connector));
  if (!Number.isFinite(minX)) return null;
  return { x: minX - 24, y: minY - 24, w: Math.max(1, maxX - minX + 48), h: Math.max(1, maxY - minY + 48) };
}

function videoLayout(settings: VideoExportSettings, outW: number, outH: number, tMs = 0): {
  camera: Camera;
  dx: number;
  dy: number;
  drawW: number;
  drawH: number;
} {
  const at = settings.durationSec > 0 ? tMs / (settings.durationSec * 1000) : 1;
  const bounds = stepBounds(at) ?? exportBounds(settings.source);
  const pxPerWorld = Math.min(outW / bounds.w, outH / bounds.h);
  const drawW = bounds.w * pxPerWorld;
  const drawH = bounds.h * pxPerWorld;
  const dx = (outW - drawW) / 2;
  const dy = (outH - drawH) / 2;
  return {
    camera: {
      x: dx - bounds.x * pxPerWorld,
      y: dy - bounds.y * pxPerWorld,
      scale: pxPerWorld,
    },
    dx,
    dy,
    drawW,
    drawH,
  };
}

export function createVideoCanvas(settings: VideoExportSettings): HTMLCanvasElement {
  const { w, h } = outputSize(settings);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

export function paintVideoFrame(canvas: HTMLCanvasElement, settings: VideoExportSettings, tMs: number): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create video canvas");
  const w = canvas.width;
  const h = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const pageFill = exportBackgroundFill(settings.background);
  if (settings.background === "transparent") ctx.clearRect(0, 0, w, h);
  else {
    ctx.fillStyle = pageFill;
    ctx.fillRect(0, 0, w, h);
  }
  const { camera, dx, dy, drawW, drawH } = videoLayout(settings, w, h, tMs);
  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, drawW, drawH);
  ctx.clip();
  withPrintInk(fillNeedsPrintInk(pageFill), pageFill, () => {
    paintScene(ctx, {
      camera,
      viewWidth: w,
      viewHeight: h,
      pixelRatio: 1,
      grid: false,
      selection: false,
      pathFocus: false,
    });
    // Rates quantize to the clip length so the final frame lands back on the first.
    if (settings.motion) {
      const scale = Math.max(0.25, settings.motionScale ?? 1);
      drawLive(ctx, tMs, undefined, { pathFocus: false, loopSeconds: settings.durationSec / scale });
    }
  });
  ctx.restore();
  if (settings.watermark) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.font = `600 ${Math.max(16, Math.round(h * 0.028))}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = "rgba(240, 236, 228, 0.62)";
    ctx.fillText("drawLapse", w - 28, h - 22);
  }
}

export function previewVideoFrame(settings: VideoExportSettings): string {
  const canvas = createVideoCanvas(settings);
  paintVideoFrame(canvas, settings, 0);
  return canvas.toDataURL("image/jpeg", 0.82);
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException("Export cancelled", "AbortError");
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

function fileStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function videoFileName(ext: string): string {
  const raw = getDocName().trim() || "canvas";
  const safe = raw.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "") || "canvas";
  return `${safe}-${fileStamp()}.${ext}`;
}

function bitrateFor(width: number, height: number): number {
  return Math.min(12_000_000, Math.max(1_500_000, Math.round(width * height * VIDEO_FPS * 0.08)));
}

const AVC_CODECS = ["avc1.4d0028", "avc1.420028", "avc1.42001f"] as const;

async function pickAvcCodec(width: number, height: number): Promise<string | null> {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") return null;
  if (typeof VideoEncoder.isConfigSupported !== "function") return null;
  const bitrate = bitrateFor(width, height);
  for (const codec of AVC_CODECS) {
    try {
      const result = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate: VIDEO_FPS,
      });
      if (result.supported) return codec;
    } catch {
      /* try next */
    }
  }
  return null;
}

function pickRecorderMime(): string {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return "";
  const types = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
  return types.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

type EncodedVideo = { blob: Blob; ext: "mp4" | "webm" };

async function encodeWithWebCodecs(
  canvas: HTMLCanvasElement,
  settings: VideoExportSettings,
  codec: string,
  signal: AbortSignal | undefined,
  onProgress: ((progress: VideoProgress) => void) | undefined,
): Promise<EncodedVideo> {
  const total = videoFrameCount(settings);
  const durationUs = Math.round(1_000_000 / VIDEO_FPS);
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: "avc",
      width: canvas.width,
      height: canvas.height,
      frameRate: VIDEO_FPS,
    },
    fastStart: "in-memory",
    firstTimestampBehavior: "offset",
  });

  let encodeError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encodeError = err;
    },
  });
  encoder.configure({
    codec,
    width: canvas.width,
    height: canvas.height,
    bitrate: bitrateFor(canvas.width, canvas.height),
    framerate: VIDEO_FPS,
    bitrateMode: "constant",
  });

  try {
    for (let i = 0; i < total; i++) {
      throwIfAborted(signal);
      if (encodeError) throw encodeError;
      paintVideoFrame(canvas, settings, (i * 1000) / VIDEO_FPS);
      const frame = new VideoFrame(canvas, {
        timestamp: i * durationUs,
        duration: durationUs,
      });
      encoder.encode(frame, { keyFrame: i % (VIDEO_FPS * 2) === 0 });
      frame.close();
      onProgress?.({ frame: i + 1, total });
      await yieldToUi();
    }
    throwIfAborted(signal);
    await encoder.flush();
    if (encodeError) throw encodeError;
    muxer.finalize();
    const buffer = target.buffer;
    if (!buffer) throw new Error("Could not encode video");
    return { blob: new Blob([buffer], { type: "video/mp4" }), ext: "mp4" };
  } finally {
    try {
      if (encoder.state !== "closed") encoder.close();
    } catch {
      /* already closed */
    }
  }
}

async function encodeWithRecorder(
  canvas: HTMLCanvasElement,
  settings: VideoExportSettings,
  mime: string,
  signal: AbortSignal | undefined,
  onProgress: ((progress: VideoProgress) => void) | undefined,
): Promise<EncodedVideo> {
  const total = videoFrameCount(settings);
  const stream = canvas.captureStream(0);
  const track = stream.getVideoTracks()[0];
  if (!track) throw new Error("Could not capture video");
  const rec = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: bitrateFor(canvas.width, canvas.height),
  });
  const chunks: Blob[] = [];
  rec.addEventListener("dataavailable", (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  });
  const stopped = new Promise<void>((resolve, reject) => {
    rec.addEventListener("stop", () => resolve(), { once: true });
    rec.addEventListener("error", () => reject(new Error("Recording failed")), { once: true });
  });
  rec.start();
  const requestFrame = (): void => {
    if ("requestFrame" in track && typeof track.requestFrame === "function") {
      track.requestFrame();
    }
  };

  try {
    for (let i = 0; i < total; i++) {
      throwIfAborted(signal);
      paintVideoFrame(canvas, settings, (i * 1000) / VIDEO_FPS);
      requestFrame();
      onProgress?.({ frame: i + 1, total });
      await yieldToUi();
    }
    throwIfAborted(signal);
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
    if (rec.state !== "inactive") rec.stop();
    await stopped;
  } catch (err) {
    if (rec.state !== "inactive") rec.stop();
    track.stop();
    throw err;
  }
  track.stop();
  const container = mime.includes("mp4") ? "mp4" : "webm";
  return { blob: new Blob(chunks, { type: container === "mp4" ? "video/mp4" : "video/webm" }), ext: container };
}

export async function downloadVideo(
  settings: VideoExportSettings,
  options?: {
    signal?: AbortSignal;
    onProgress?: (progress: VideoProgress) => void;
  },
): Promise<void> {
  throwIfAborted(options?.signal);
  const pro = (await currentTier()) === "pro";
  settings = clampVideoSettings(settings, pro);
  throwIfAborted(options?.signal);
  await preloadSceneImages();
  throwIfAborted(options?.signal);
  const canvas = createVideoCanvas(settings);
  paintVideoFrame(canvas, settings, 0);
  const codec = await pickAvcCodec(canvas.width, canvas.height);
  throwIfAborted(options?.signal);
  let encoded: EncodedVideo;
  if (codec) {
    try {
      encoded = await encodeWithWebCodecs(canvas, settings, codec, options?.signal, options?.onProgress);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") throw err;
      encoded = await encodeWithRecorder(
        canvas,
        settings,
        pickRecorderMime() || fallbackRecorderMime(),
        options?.signal,
        options?.onProgress,
      );
    }
  } else {
    encoded = await encodeWithRecorder(
      canvas,
      settings,
      pickRecorderMime() || fallbackRecorderMime(),
      options?.signal,
      options?.onProgress,
    );
  }
  throwIfAborted(options?.signal);
  downloadBlob(encoded.blob, videoFileName(encoded.ext));
}

function fallbackRecorderMime(): string {
  const mime = pickRecorderMime();
  if (mime) return mime;
  throw new Error("This browser cannot export video");
}
