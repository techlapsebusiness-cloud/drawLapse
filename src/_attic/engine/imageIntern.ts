import type { Shape } from "./types";

const srcIntern = new Map<string, string>();

export function internImageSrc(src: string): string {
  const hit = srcIntern.get(src);
  if (hit) return hit;
  srcIntern.set(src, src);
  return src;
}

export function internShapeImages(value: unknown): void {
  if (!value || typeof value !== "object") return;
  const rec = value as { kind?: string; src?: string; bucket?: string; value?: unknown };
  if (rec.kind === "image" && rec.src) {
    rec.src = internImageSrc(rec.src);
    return;
  }
  if (rec.bucket && rec.value) internShapeImages(rec.value);
}

export function forgetUnreferencedSrcs(used: Iterable<string>): void {
  const keep = new Set(used);
  for (const src of srcIntern.keys()) {
    if (!keep.has(src)) srcIntern.delete(src);
  }
}

export function internDocumentImages(shapes: readonly Shape[]): void {
  for (const shape of shapes) internShapeImages(shape);
}
