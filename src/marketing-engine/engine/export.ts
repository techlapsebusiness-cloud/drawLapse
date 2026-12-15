import { drawingBounds, toWorld } from "./camera";
import { getViewportSize, paintScene } from "./render";
import { selectionBounds } from "./selection";
import { fillNeedsPrintInk, setPrintInkActive, toPrintInk, PAPER_THEMES, type PaperTheme } from "./theme";
import { scene } from "./scene";
import { useUI } from "../ui/store";
import type { Camera, Connector, Shape, Stroke, TextStyle } from "./types";

export const FOOTER_TEXT = "Made with love by Techlapse";
const FOOTER_BEFORE = "Made with ";
const FOOTER_AFTER = " by Techlapse";
const HEART_COLOR = "#c0392b";

function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  const s = size / 24;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = HEART_COLOR;
  ctx.beginPath();
  ctx.moveTo(0, 6.2);
  ctx.bezierCurveTo(-2.2, 1.2, -11.2, 1.6, -11.2, -5.4);
  ctx.bezierCurveTo(-11.2, -9.6, -7.8, -12.2, -4, -12.2);
  ctx.bezierCurveTo(-1.6, -12.2, 0.2, -11, 0, -8.8);
  ctx.bezierCurveTo(-0.2, -11, 1.6, -12.2, 4, -12.2);
  ctx.bezierCurveTo(7.8, -12.2, 11.2, -9.6, 11.2, -5.4);
  ctx.bezierCurveTo(11.2, 1.6, 2.2, 1.2, 0, 6.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFooter(ctx: CanvasRenderingContext2D, pageW: number, footerY: number, dpi: number, color: string): void {
  const fontPx = Math.max(10, Math.round(dpi * 0.075));
  ctx.font = `600 ${fontPx}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const beforeW = ctx.measureText(FOOTER_BEFORE).width;
  const afterW = ctx.measureText(FOOTER_AFTER).width;
  const heart = fontPx * 1.15;
  const gap = fontPx * 0.22;
  const total = beforeW + heart + gap * 2 + afterW;
  let x = (pageW - total) / 2;
  ctx.fillStyle = color;
  ctx.fillText(FOOTER_BEFORE, x, footerY);
  x += beforeW + gap + heart / 2;
  drawHeart(ctx, x, footerY + fontPx * 0.06, heart);
  x += heart / 2 + gap;
  ctx.fillStyle = color;
  ctx.fillText(FOOTER_AFTER, x, footerY);
}

export type PaperId = "a4" | "letter" | "legal" | "a3" | "a5";
export type PageSource = "drawing" | "view" | "selection";
export type PageScaleMode = "fit" | "fit-width" | "actual" | "custom";
export type PageAlign = "tl" | "t" | "tr" | "l" | "c" | "r" | "bl" | "b" | "br";
export type PageBackground = "theme" | "white" | "transparent";

export type ExportSettings = {
  source: PageSource;
  paper: PaperId;
  landscape: boolean;
  marginMm: number;
  scale: PageScaleMode;
  customScale: number;
  align: PageAlign;
  background: PageBackground;
  grid: boolean;
};

export const PAPER_SIZES_MM: Record<PaperId, { w: number; h: number; label: string }> = {
  a4: { w: 210, h: 297, label: "A4" },
  letter: { w: 215.9, h: 279.4, label: "Letter" },
  legal: { w: 215.9, h: 355.6, label: "Legal" },
  a3: { w: 297, h: 420, label: "A3" },
  a5: { w: 148, h: 210, label: "A5" },
};

export const DEFAULT_EXPORT: ExportSettings = {
  source: "drawing",
  paper: "a4",
  landscape: false,
  marginMm: 12,
  scale: "fit",
  customScale: 100,
  align: "c",
  background: "white",
  grid: false,
};

const WORLD_PAD = 24;
const FOOTER_MM = 12;
const MAX_EDGE = 4096;

export type WorldBox = { x: number; y: number; w: number; h: number };

export function paperSizeMm(settings: ExportSettings): { w: number; h: number } {
  const base = PAPER_SIZES_MM[settings.paper];
  return settings.landscape ? { w: base.h, h: base.w } : { w: base.w, h: base.h };
}

export function exportBounds(source: PageSource): WorldBox {
  if (source === "selection") {
    const box = selectionBounds();
    if (box && box.w > 1 && box.h > 1) {
      return {
        x: box.x - WORLD_PAD,
        y: box.y - WORLD_PAD,
        w: box.w + WORLD_PAD * 2,
        h: box.h + WORLD_PAD * 2,
      };
    }
  }
  if (source === "view") {
    const { width, height } = getViewportSize();
    const a = toWorld(0, 0);
    const b = toWorld(Math.max(1, width), Math.max(1, height));
    return {
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      w: Math.max(1, Math.abs(b.x - a.x)),
      h: Math.max(1, Math.abs(b.y - a.y)),
    };
  }
  const [x0, y0, x1, y1] = drawingBounds();
  return {
    x: x0 - WORLD_PAD,
    y: y0 - WORLD_PAD,
    w: Math.max(1, x1 - x0 + WORLD_PAD * 2),
    h: Math.max(1, y1 - y0 + WORLD_PAD * 2),
  };
}

function currentTheme(): PaperTheme {
  return useUI.getState().paperTheme;
}

export function exportBackgroundFill(background: PageBackground): string {
  if (background === "transparent") return "rgba(0,0,0,0)";
  if (background === "white") return PAPER_THEMES.paper.paper;
  return PAPER_THEMES[currentTheme()].paper;
}

function fillFor(background: PageBackground): string {
  return exportBackgroundFill(background);
}

function remapTextStyle(style: TextStyle | undefined): TextStyle | undefined {
  if (!style?.color) return style;
  return { ...style, color: toPrintInk(style.color) };
}

/** Temporarily paint night-paper cream as dark ink so PDF / print stays readable. */
export function withPrintInk<T>(enabled: boolean, pageFill: string, run: () => T): T {
  if (!enabled) return run();
  const shapes = scene.shapes;
  const strokes = scene.strokes;
  const connectors = scene.connectors;
  scene.shapes = shapes.map((shape: Shape) => ({
    ...shape,
    color: toPrintInk(shape.color),
    textStyle: remapTextStyle(shape.textStyle),
  }));
  scene.strokes = strokes.map((stroke: Stroke) => ({ ...stroke, color: toPrintInk(stroke.color) }));
  scene.connectors = connectors.map((connector: Connector) => ({
    ...connector,
    color: toPrintInk(connector.color),
    textStyle: remapTextStyle(connector.textStyle),
  }));
  setPrintInkActive(true, pageFill);
  try {
    return run();
  } finally {
    setPrintInkActive(false);
    scene.shapes = shapes;
    scene.strokes = strokes;
    scene.connectors = connectors;
  }
}

function footerFill(background: PageBackground): string {
  if (background === "white") return PAPER_THEMES.paper.muted;
  return PAPER_THEMES[currentTheme()].muted;
}

export function rasterizeScene(
  bounds: WorldBox,
  pxPerWorld: number,
  background: PageBackground,
  grid: boolean,
): HTMLCanvasElement {
  let w = Math.max(1, Math.ceil(bounds.w * pxPerWorld));
  let h = Math.max(1, Math.ceil(bounds.h * pxPerWorld));
  const longest = Math.max(w, h);
  if (longest > MAX_EDGE) {
    const shrink = MAX_EDGE / longest;
    w = Math.max(1, Math.floor(w * shrink));
    h = Math.max(1, Math.floor(h * shrink));
    pxPerWorld *= shrink;
  }
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create export canvas");
  const pageFill = fillFor(background);
  if (background !== "transparent") {
    ctx.fillStyle = pageFill;
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.clearRect(0, 0, w, h);
  }
  const camera: Camera = {
    x: -bounds.x * pxPerWorld,
    y: -bounds.y * pxPerWorld,
    scale: pxPerWorld,
  };
  withPrintInk(fillNeedsPrintInk(pageFill), pageFill, () => {
    paintScene(ctx, {
      camera,
      viewWidth: w,
      viewHeight: h,
      pixelRatio: 1,
      grid,
      selection: false,
      pathFocus: false,
    });
  });
  return canvas;
}

function alignOffset(
  align: PageAlign,
  boxW: number,
  boxH: number,
  drawW: number,
  drawH: number,
): { x: number; y: number } {
  const ax = align === "tl" || align === "l" || align === "bl" ? 0 : align === "tr" || align === "r" || align === "br" ? 1 : 0.5;
  const ay = align === "tl" || align === "t" || align === "tr" ? 0 : align === "bl" || align === "b" || align === "br" ? 1 : 0.5;
  return { x: (boxW - drawW) * ax, y: (boxH - drawH) * ay };
}

export function composePage(settings: ExportSettings, dpi = 150, guides = false): HTMLCanvasElement {
  const paper = paperSizeMm(settings);
  const pageW = Math.max(1, Math.round((paper.w / 25.4) * dpi));
  const pageH = Math.max(1, Math.round((paper.h / 25.4) * dpi));
  const margin = Math.max(0, (settings.marginMm / 25.4) * dpi);
  const footer = (FOOTER_MM / 25.4) * dpi;
  const boxX = margin;
  const boxY = margin;
  const boxW = Math.max(1, pageW - margin * 2);
  const boxH = Math.max(1, pageH - margin * 2 - footer);

  const bounds = exportBounds(settings.source);
  const pxPerWorldActual = dpi / 96;
  const fit = Math.min(boxW / bounds.w, boxH / bounds.h);
  const fitWidth = boxW / bounds.w;
  let pxPerWorld = fit;
  if (settings.scale === "fit-width") pxPerWorld = fitWidth;
  else if (settings.scale === "actual") pxPerWorld = pxPerWorldActual;
  else if (settings.scale === "custom") pxPerWorld = pxPerWorldActual * (settings.customScale / 100);
  pxPerWorld = Math.max(0.01, pxPerWorld);

  const drawing = rasterizeScene(bounds, pxPerWorld, settings.background, settings.grid);
  const origin = alignOffset(settings.align, boxW, boxH, drawing.width, drawing.height);

  const page = document.createElement("canvas");
  page.width = pageW;
  page.height = pageH;
  const ctx = page.getContext("2d");
  if (!ctx) throw new Error("Could not create page canvas");
  if (settings.background !== "transparent") {
    ctx.fillStyle = fillFor(settings.background);
    ctx.fillRect(0, 0, pageW, pageH);
  } else {
    ctx.clearRect(0, 0, pageW, pageH);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(boxX, boxY, boxW, boxH);
  ctx.clip();
  ctx.drawImage(drawing, boxX + origin.x, boxY + origin.y);
  ctx.restore();

  if (guides) {
    ctx.save();
    ctx.strokeStyle = "rgba(105, 101, 219, 0.4)";
    ctx.setLineDash([Math.max(3, dpi * 0.035), Math.max(2, dpi * 0.025)]);
    ctx.lineWidth = Math.max(1, dpi * 0.012);
    ctx.strokeRect(boxX + 0.5, boxY + 0.5, boxW - 1, boxH - 1);
    ctx.restore();
  }

  drawFooter(ctx, pageW, pageH - footer / 2, dpi, footerFill(settings.background));
  return page;
}

export function previewPage(settings: ExportSettings): string {
  return composePage(settings, 72, true).toDataURL("image/jpeg", 0.82);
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

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not encode image"));
      },
      type,
      quality,
    );
  });
}

export async function downloadPng(settings: ExportSettings, multiplier = 1): Promise<void> {
  const page = composePage(settings, 150 * multiplier);
  const blob = await canvasToBlob(page, "image/png");
  const suffix = multiplier === 1 ? "" : `@${multiplier}x`;
  downloadBlob(blob, `canvas-${fileStamp()}${suffix}.png`);
}

export async function downloadJpeg(settings: ExportSettings): Promise<void> {
  const page = composePage({ ...settings, background: settings.background === "transparent" ? "white" : settings.background }, 150);
  const blob = await canvasToBlob(page, "image/jpeg", 0.92);
  downloadBlob(blob, `canvas-${fileStamp()}.jpg`);
}

export async function downloadPdf(settings: ExportSettings): Promise<void> {
  const pages = composePdfPages({ ...settings, background: "white" }, 150);
  const encoded: { bytes: Uint8Array; w: number; h: number }[] = [];
  for (const page of pages) {
    const jpeg = await canvasToBlob(page, "image/jpeg", 0.92);
    encoded.push({ bytes: new Uint8Array(await jpeg.arrayBuffer()), w: page.width, h: page.height });
  }
  const paper = paperSizeMm(settings);
  const wPt = (paper.w / 25.4) * 72;
  const hPt = (paper.h / 25.4) * 72;
  const blob = assemblePdf(encoded, wPt, hPt);
  downloadBlob(blob, `canvas-${fileStamp()}.pdf`);
}

function composePdfPages(settings: ExportSettings, dpi: number): HTMLCanvasElement[] {
  if (settings.scale === "fit" || settings.scale === "fit-width") {
    return [composePage(settings, dpi)];
  }
  const paper = paperSizeMm(settings);
  const pageW = Math.max(1, Math.round((paper.w / 25.4) * dpi));
  const pageH = Math.max(1, Math.round((paper.h / 25.4) * dpi));
  const margin = Math.max(0, (settings.marginMm / 25.4) * dpi);
  const boxW = Math.max(1, pageW - margin * 2);
  const boxH = Math.max(1, pageH - margin * 2 - (FOOTER_MM / 25.4) * dpi);
  const bounds = exportBounds(settings.source);
  const pxPerWorldActual = dpi / 96;
  const pxPerWorld =
    settings.scale === "custom" ? pxPerWorldActual * (settings.customScale / 100) : pxPerWorldActual;
  const drawing = rasterizeScene(bounds, pxPerWorld, settings.background, settings.grid);
  const cols = Math.max(1, Math.ceil(drawing.width / boxW));
  const rows = Math.max(1, Math.ceil(drawing.height / boxH));
  if (cols * rows === 1) return [composePage(settings, dpi)];
  const pages: HTMLCanvasElement[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const page = composePage(settings, dpi);
      const ctx = page.getContext("2d");
      if (!ctx) continue;
      ctx.fillStyle = fillFor("white");
      ctx.fillRect(0, 0, page.width, page.height);
      ctx.drawImage(drawing, margin - col * boxW, margin - row * boxH);
      drawFooter(ctx, page.width, page.height - ((FOOTER_MM / 25.4) * dpi) / 2, dpi, footerFill("white"));
      pages.push(page);
    }
  }
  return pages.length > 0 ? pages : [composePage(settings, dpi)];
}

export async function printPage(settings: ExportSettings): Promise<void> {
  const page = composePage({ ...settings, background: "white" }, 150);
  const url = page.toDataURL("image/jpeg", 0.92);
  const paper = paperSizeMm(settings);
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.position = "fixed";
  frame.style.right = "0";
  frame.style.bottom = "0";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) {
    frame.remove();
    throw new Error("Could not open print frame");
  }
  doc.open();
  doc.write(`<!doctype html><html><head><title>Print</title>
<style>
@page { size: ${paper.w}mm ${paper.h}mm; margin: 0; }
html, body { margin: 0; width: 100%; height: 100%; }
img { width: 100%; height: 100%; display: block; object-fit: fill; }
</style></head><body><img src="${url}" alt="" /></body></html>`);
  doc.close();
  const img = doc.querySelector("img");
  const cleanup = (): void => {
    frame.remove();
  };
  const run = (): void => {
    const win = frame.contentWindow;
    win?.addEventListener("afterprint", cleanup, { once: true });
    win?.focus();
    win?.print();
    window.setTimeout(cleanup, 60_000);
  };
  if (img && !img.complete) img.addEventListener("load", run, { once: true });
  else run();
}

const encoder = new TextEncoder();

function assemblePdf(
  pages: { bytes: Uint8Array; w: number; h: number }[],
  pageW: number,
  pageH: number,
): Blob {
  const enc = (s: string) => encoder.encode(s);
  const parts: Uint8Array[] = [];
  const offsets = [0];
  let size = 0;
  const add = (chunk: Uint8Array): void => {
    parts.push(chunk);
    size += chunk.length;
  };
  const addObj = (text: string): void => {
    offsets.push(size);
    add(enc(text));
  };

  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
  add(enc("%PDF-1.4\n"));
  addObj("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  addObj(`2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>\nendobj\n`);
  pages.forEach((page, i) => {
    const pageObj = 3 + i * 3;
    const imageObj = 4 + i * 3;
    const contentObj = 5 + i * 3;
    const content = `q ${pageW.toFixed(2)} 0 0 ${pageH.toFixed(2)} 0 0 cm /Im${i} Do Q`;
    addObj(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /XObject << /Im${i} ${imageObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`,
    );
    offsets.push(size);
    add(
      enc(
        `${imageObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${page.w} /Height ${page.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`,
      ),
    );
    add(page.bytes);
    add(enc("\nendstream\nendobj\n"));
    addObj(`${contentObj} 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`);
  });

  const xrefPos = size;
  const objCount = 2 + pages.length * 3;
  const pad10 = (n: number) => String(n).padStart(10, "0");
  let xref = `xref\n0 ${objCount + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objCount; i++) xref += `${pad10(offsets[i] ?? 0)} 00000 n \n`;
  add(enc(`${xref}trailer\n<< /Size ${objCount + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`));

  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return new Blob([out], { type: "application/pdf" });
}
