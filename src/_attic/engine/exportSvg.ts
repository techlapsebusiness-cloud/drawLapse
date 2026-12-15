import { exportBackgroundFill, exportBounds, type ExportSettings } from "./export";
import { getDocName } from "./persist";
import { scene } from "./scene";
import { arrowShapePath, connectorPath } from "./connectors";
import { opacityOf } from "./element";
import type { Shape, Stroke, Vec2 } from "./types";

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
}

function poly(points: readonly Vec2[]): string {
  return points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(" ");
}

function strokePath(stroke: Stroke): string {
  return `<path d="${esc(poly(stroke.points))}" fill="none" stroke="${esc(stroke.color)}" stroke-width="${stroke.size}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacityOf(stroke)}"${stroke.highlighter ? ' style="mix-blend-mode:multiply"' : ""} />`;
}

function shapeMarkup(shape: Shape): string {
  const op = `opacity="${opacityOf(shape)}"`;
  const stroke = `stroke="${esc(shape.color)}" stroke-width="${Math.max(1.2, shape.size * 0.55)}"`;
  const fill =
    shape.fill === "solid"
      ? `fill="${esc(shape.fillColor ?? shape.color)}"`
      : shape.fill === "tint"
        ? `fill="${esc(shape.fillColor ?? shape.color)}" fill-opacity="0.14"`
        : `fill="none"`;
  if (shape.kind === "circle") {
    return `<ellipse cx="${shape.cx}" cy="${shape.cy}" rx="${shape.rx}" ry="${shape.ry}" ${fill} ${stroke} ${op} />`;
  }
  if (shape.kind === "rect" || shape.kind === "note" || shape.kind === "frame" || shape.kind === "text" || shape.kind === "stamp" || shape.kind === "image") {
    const text =
      shape.text && shape.kind !== "image"
        ? `<text x="${shape.x + shape.w / 2}" y="${shape.y + shape.h / 2}" text-anchor="middle" dominant-baseline="middle" fill="${esc(shape.textStyle?.color ?? shape.color)}" font-size="${shape.textStyle?.fontSize ?? 16}" ${op}>${esc(shape.text)}</text>`
        : "";
    const image =
      shape.kind === "image" && shape.src
        ? `<image href="${esc(shape.src)}" x="${shape.x}" y="${shape.y}" width="${shape.w}" height="${shape.h}" ${op} />`
        : "";
    return `<rect x="${shape.x}" y="${shape.y}" width="${shape.w}" height="${shape.h}" rx="6" ${fill} ${stroke} ${op} />${text}${image}`;
  }
  if (shape.kind === "polygon") {
    const d = shape.vertices.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
    return `<polygon points="${d}" ${fill} ${stroke} ${op} />`;
  }
  if (shape.kind === "cylinder") {
    return `<rect x="${shape.x}" y="${shape.y}" width="${shape.w}" height="${shape.h}" ${fill} ${stroke} ${op} /><ellipse cx="${shape.x + shape.w / 2}" cy="${shape.y}" rx="${shape.w / 2}" ry="${Math.min(18, shape.h * 0.12)}" ${fill} ${stroke} ${op} />`;
  }
  if (shape.kind === "arrow") {
    const pts = arrowShapePath(shape);
    if (!pts) return "";
    return `<path d="${esc(poly(pts))}" fill="none" ${stroke} ${op} />`;
  }
  return "";
}

export function sceneToSvg(settings: ExportSettings): string {
  const bounds = exportBounds(settings.source);
  const bg = settings.background === "transparent" ? "none" : exportBackgroundFill(settings.background);
  const parts: string[] = [];
  if (bg !== "none") {
    parts.push(`<rect x="${bounds.x}" y="${bounds.y}" width="${bounds.w}" height="${bounds.h}" fill="${esc(bg)}" />`);
  }
  for (const shape of scene.shapes) parts.push(shapeMarkup(shape));
  for (const stroke of scene.strokes) parts.push(strokePath(stroke));
  for (const connector of scene.connectors) {
    const pts = connectorPath(connector);
    if (!pts) continue;
    parts.push(
      `<path d="${esc(poly(pts))}" fill="none" stroke="${esc(connector.color)}" stroke-width="${connector.size}" opacity="${opacityOf(connector)}" />`,
    );
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}" width="${Math.round(bounds.w)}" height="${Math.round(bounds.h)}">\n${parts.join("\n")}\n</svg>\n`;
}

export async function downloadSvg(settings: ExportSettings): Promise<void> {
  const svg = sceneToSvg(settings);
  const blob = new Blob([svg], { type: "image/svg+xml" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${getDocName() || "canvas"}.svg`;
  a.click();
  URL.revokeObjectURL(url);
}
