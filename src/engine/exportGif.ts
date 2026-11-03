import { currentTier } from "../license";
import { clampVideoSettings, createVideoCanvas, paintVideoFrame, type VideoExportSettings, type VideoProgress } from "./exportVideo";
import { getDocName } from "./persist";
import { preloadSceneImages } from "./images";

function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function lzw(indices: Uint8Array, minCode: number): Uint8Array {
  const clear = 1 << minCode;
  const eoi = clear + 1;
  let codeSize = minCode + 1;
  let nextCode = eoi + 1;
  const dict = new Map<string, number>();
  const out: number[] = [];
  let buf = 0;
  let bits = 0;
  const write = (code: number): void => {
    buf |= code << bits;
    bits += codeSize;
    while (bits >= 8) {
      out.push(buf & 255);
      buf >>= 8;
      bits -= 8;
    }
  };
  write(clear);
  let w = String.fromCharCode(indices[0] ?? 0);
  for (let i = 1; i < indices.length; i++) {
    const c = String.fromCharCode(indices[i] ?? 0);
    const wc = w + c;
    if (dict.has(wc)) {
      w = wc;
      continue;
    }
    write(dict.get(w) ?? w.charCodeAt(0));
    if (nextCode < 4096) {
      dict.set(wc, nextCode++);
      if (nextCode >= 1 << codeSize && codeSize < 12) codeSize += 1;
    } else {
      write(clear);
      dict.clear();
      codeSize = minCode + 1;
      nextCode = eoi + 1;
    }
    w = c;
  }
  write(dict.get(w) ?? w.charCodeAt(0));
  write(eoi);
  if (bits > 0) out.push(buf & 255);
  return Uint8Array.from(out);
}

function quantize(data: Uint8ClampedArray, palette: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length / 4);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    let best = 0;
    let dist = Infinity;
    for (let c = 0; c < 256; c++) {
      const dr = r - (palette[c * 3] ?? 0);
      const dg = g - (palette[c * 3 + 1] ?? 0);
      const db = b - (palette[c * 3 + 2] ?? 0);
      const d = dr * dr + dg * dg + db * db;
      if (d < dist) {
        dist = d;
        best = c;
        if (d === 0) break;
      }
    }
    out[p] = best;
  }
  return out;
}

function buildPalette(frames: ImageData[]): Uint8Array {
  const palette = new Uint8Array(256 * 3);
  let n = 0;
  const seen = new Set<number>();
  for (const frame of frames) {
    const data = frame.data;
    for (let i = 0; i < data.length && n < 256; i += 16) {
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      const key = (r << 16) | (g << 8) | b;
      if (seen.has(key)) continue;
      seen.add(key);
      palette[n * 3] = r;
      palette[n * 3 + 1] = g;
      palette[n * 3 + 2] = b;
      n += 1;
    }
  }
  while (n < 256) {
    palette[n * 3] = palette[(n % Math.max(1, n)) * 3] ?? 0;
    n += 1;
  }
  return palette;
}

function encodeGif(frames: ImageData[], delayCs: number): Blob {
  const w = frames[0]?.width ?? 1;
  const h = frames[0]?.height ?? 1;
  const palette = buildPalette(frames);
  const parts: Uint8Array[] = [];
  const header = new Uint8Array(13 + 768);
  header.set([71, 73, 70, 56, 57, 97, w & 255, w >> 8, h & 255, h >> 8, 0xf7, 0, 0]);
  header.set(palette, 13);
  parts.push(header);
  parts.push(Uint8Array.from([0x21, 0xff, 0x0b, 78, 69, 84, 83, 67, 65, 80, 69, 50, 46, 48, 0x03, 0x01, 0, 0, 0]));
  for (const frame of frames) {
    const gce = Uint8Array.from([0x21, 0xf9, 4, 4, delayCs & 255, delayCs >> 8, 0, 0]);
    const img = new Uint8Array(10);
    img.set([0x2c, 0, 0, 0, 0, w & 255, w >> 8, h & 255, h >> 8, 0]);
    const indices = quantize(frame.data, palette);
    const compressed = lzw(indices, 8);
    const blocks: number[] = [8];
    for (let i = 0; i < compressed.length; i += 255) {
      const slice = compressed.subarray(i, Math.min(compressed.length, i + 255));
      blocks.push(slice.length);
      blocks.push(...slice);
    }
    blocks.push(0);
    parts.push(gce, img, Uint8Array.from(blocks));
  }
  parts.push(Uint8Array.from([0x3b]));
  let size = 0;
  for (const part of parts) size += part.length;
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return new Blob([out], { type: "image/gif" });
}

export async function downloadGif(
  settings: VideoExportSettings,
  options?: { signal?: AbortSignal; onProgress?: (progress: VideoProgress) => void },
): Promise<void> {
  const pro = (await currentTier()) === "pro";
  settings = clampVideoSettings(settings, pro);
  await preloadSceneImages();
  const canvas = createVideoCanvas({ ...settings, size: "720p" });
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Could not create GIF canvas");
  const fps = 12;
  const total = settings.durationSec * fps;
  const frames: ImageData[] = [];
  const small = document.createElement("canvas");
  const scale = 0.5;
  small.width = Math.max(2, Math.round(canvas.width * scale) & ~1);
  small.height = Math.max(2, Math.round(canvas.height * scale) & ~1);
  const smallCtx = small.getContext("2d");
  if (!smallCtx) throw new Error("Could not create GIF canvas");
  for (let i = 0; i < total; i++) {
    if (options?.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    paintVideoFrame(canvas, settings, (i * 1000) / fps);
    smallCtx.drawImage(canvas, 0, 0, small.width, small.height);
    frames.push(smallCtx.getImageData(0, 0, small.width, small.height));
    options?.onProgress?.({ frame: i + 1, total });
    await new Promise((r) => requestAnimationFrame(r));
  }
  const blob = encodeGif(frames, Math.round(100 / fps));
  downloadBlob(blob, `${getDocName() || "canvas"}.gif`);
}
