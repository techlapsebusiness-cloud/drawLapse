import { forgetUnreferencedSrcs, internImageSrc, internShapeImages } from "./imageIntern";
import { pushOp } from "./history";
import { markPaperDirty, newStrokeId, scene } from "./scene";
import { refreshShapeBbox } from "./shapes";
import { setSelection } from "./selection";
import type { Shape } from "./types";

export type PendingImage = {
  src: string;
  naturalW: number;
  naturalH: number;
  blob?: Blob;
};

const MAX_EDGE = 2048;
const cache = new Map<string, HTMLImageElement>();
const blobById = new Map<string, Blob>();

export function pruneImageCache(): void {
  const used = new Set<string>();
  const usedIds = new Set<string>();
  for (const shape of scene.shapes) {
    if (shape.kind !== "image") continue;
    if (shape.src) used.add(shape.src);
    usedIds.add(shape.id);
  }
  for (const [src, img] of cache) {
    if (used.has(src)) continue;
    img.onload = null;
    img.onerror = null;
    img.src = "";
    cache.delete(src);
  }
  for (const id of blobById.keys()) {
    if (!usedIds.has(id)) blobById.delete(id);
  }
  forgetUnreferencedSrcs(used);
}

export function rememberImageBlob(id: string, blob: Blob): void {
  blobById.set(id, blob);
}

export function getImageBlob(id: string): Blob | undefined {
  return blobById.get(id);
}

export async function blobFromDataUrl(src: string): Promise<Blob | null> {
  try {
    const res = await fetch(src);
    return await res.blob();
  } catch {
    return null;
  }
}

export async function dataUrlFromBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Read failed"));
    reader.readAsDataURL(blob);
  });
}

export function getCachedImage(src: string, onReady?: () => void): HTMLImageElement | null {
  const interned = internImageSrc(src);
  const existing = cache.get(interned);
  if (existing) return existing.complete && existing.naturalWidth > 0 ? existing : null;
  const img = new Image();
  img.onload = () => onReady?.();
  img.onerror = () => cache.delete(src);
  img.src = interned;
  cache.set(interned, img);
  return null;
}

export function preloadImage(src: string): Promise<HTMLImageElement | null> {
  const existing = cache.get(src);
  if (existing?.complete && existing.naturalWidth > 0) return Promise.resolve(existing);
  return new Promise((resolve) => {
    const img = existing ?? new Image();
    const finish = (): void => {
      if (img.complete && img.naturalWidth > 0) resolve(img);
      else {
        cache.delete(src);
        resolve(null);
      }
    };
    img.addEventListener("load", finish, { once: true });
    img.addEventListener(
      "error",
      () => {
        cache.delete(src);
        resolve(null);
      },
      { once: true },
    );
    if (!existing) {
      img.src = src;
      cache.set(src, img);
    } else if (img.complete) {
      finish();
    }
  });
}

export async function preloadSceneImages(): Promise<void> {
  const srcs = scene.shapes
    .map((shape) => (shape.kind === "image" ? shape.src : undefined))
    .filter((src): src is string => Boolean(src));
  if (srcs.length === 0) return;
  await Promise.all(srcs.map((src) => preloadImage(src)));
}

function canvasToPending(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number,
): Promise<{ src: string; blob: Blob }> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Could not encode image"));
          return;
        }
        const reader = new FileReader();
        reader.onload = () => resolve({ src: internImageSrc(String(reader.result)), blob });
        reader.onerror = () => reject(reader.error ?? new Error("Read failed"));
        reader.readAsDataURL(blob);
      },
      type,
      quality,
    );
  });
}

export async function readImageFile(file: File): Promise<PendingImage | null> {
  if (!file.type.startsWith("image/")) return null;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return null;
    }
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const png = file.type === "image/png" || file.type === "image/gif" || file.type === "image/svg+xml";
    const encoded = await canvasToPending(canvas, png ? "image/png" : "image/jpeg", png ? undefined : 0.84);
    return { src: encoded.src, naturalW: w, naturalH: h, blob: encoded.blob };
  } catch {
    return readImageFallback(file);
  }
}

function readImageFallback(file: File): Promise<PendingImage | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result ?? "");
      if (!src) {
        resolve(null);
        return;
      }
      const img = new Image();
      img.onload = () =>
        resolve({ src: internImageSrc(src), naturalW: img.naturalWidth, naturalH: img.naturalHeight });
      img.onerror = () => resolve(null);
      img.src = src;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

export function imageSize(pending: PendingImage, max = 320): { w: number; h: number } {
  const s = Math.min(max / Math.max(1, pending.naturalW), max / Math.max(1, pending.naturalH));
  return {
    w: Math.max(32, pending.naturalW * s),
    h: Math.max(32, pending.naturalH * s),
  };
}

export function createImageShape(x: number, y: number, w: number, h: number, pending: PendingImage): Shape {
  const shape: Shape = {
    id: newStrokeId(),
    kind: "image",
    color: "#000000",
    size: 2,
    x,
    y,
    w: Math.max(16, w),
    h: Math.max(16, h),
    src: internImageSrc(pending.src),
    naturalW: pending.naturalW,
    naturalH: pending.naturalH,
    bbox: [0, 0, 0, 0],
  };
  refreshShapeBbox(shape);
  return shape;
}

export function commitImage(shape: Shape, blob?: Blob): void {
  internShapeImages(shape);
  scene.shapes.push(shape);
  setSelection([shape.id]);
  pushOp({ type: "add", item: { bucket: "shapes", value: shape } });
  if (blob) rememberImageBlob(shape.id, blob);
  else if (shape.kind === "image" && shape.src) {
    void blobFromDataUrl(shape.src).then((next) => {
      if (next) rememberImageBlob(shape.id, next);
    });
  }
  markPaperDirty();
}
