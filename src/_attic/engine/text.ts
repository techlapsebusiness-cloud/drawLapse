import { useUI } from "../ui/store";
import { toScreen } from "./camera";
import { connectorMid, connectorPath } from "./connectors";
import { rotationOf } from "./geom";
import { pushOp } from "./history";
import { hitTestConnectors } from "./hit";
import { adoptIntoFrames } from "./layout";
import { pointHitsShape } from "./recognize";
import { getConnectorById, getShapeById, markPaperDirty, markSelectionChanged, scene } from "./scene";
import { setSelection } from "./selection";
import { placeBoxFor } from "./placeSize";
import { createShapeFromBox, refreshShapeBbox, shapeCenter, shapeLocalRect } from "./shapes";
import { TEXT_FONT, layoutStyledText } from "./textMeasure";
import { resolveTextStyle, textPad, textWrapWidth } from "./textStyle";
import type { Connector, Shape, Vec2 } from "./types";

export { TEXT_FONT, layoutStyledText, measureLines, wrapLines } from "./textMeasure";
export {
  TEXT_SIZE_PRESETS,
  drawLaidLines,
  fontSizeForArrow,
  fontSizeForShape,
  isTextStyleHost,
  layoutHostText,
  resolveTextStyle,
  textPad,
  textWrapWidth,
} from "./textStyle";
export const PAPER_FILL = "#f4f1ea";

export type TextTarget =
  | { bucket: "shapes"; id: string }
  | { bucket: "connectors"; id: string };

type EditSession = {
  target: TextTarget;
  before: string | undefined;
  textarea: HTMLTextAreaElement;
  host: HTMLElement;
};

let session: EditSession | null = null;
let closing = false;

export function isTextEditing(): boolean {
  return session !== null;
}

export function relayoutTextEditor(): void {
  if (session?.target.bucket === "shapes") {
    const shape = getShapeById(session.target.id);
    if (shape) fitTextShape(shape, session.textarea.value);
  }
  layoutEditor();
}

function enterCommitsHost(target: TextTarget): boolean {
  if (target.bucket === "connectors") return true;
  const shape = getShapeById(target.id);
  return shape?.kind !== "text" && shape?.kind !== "note";
}

/** Grow a free-text box so the selection frame fully covers the glyphs. */
export function fitTextShape(shape: Shape, raw?: string): void {
  if (shape.kind !== "text") return;
  const style = resolveTextStyle(shape);
  const pad = textPad(shape);
  const value = (raw ?? shape.text ?? "").replace(/\s+$/g, "");
  if (!value) {
    const minH = Math.max(shape.h, style.fontSize * 1.6);
    const cy = shape.y + shape.h / 2;
    shape.h = minH;
    shape.y = cy - minH / 2;
    refreshShapeBbox(shape);
    return;
  }
  const wrapW = Math.max(textWrapWidth(shape), style.fontSize * 8);
  const measured = layoutStyledText(value, wrapW, style.fontCss, style.list);
  const nextW = Math.max(measured.w + pad.x + 10, 40);
  const nextH = Math.max(12 + style.fontSize * 0.4 + measured.h + pad.y * 0.5, style.fontSize * 1.4);
  const cx = shape.x + shape.w / 2;
  const cy = shape.y + shape.h / 2;
  shape.w = nextW;
  shape.h = nextH;
  shape.x = cx - nextW / 2;
  shape.y = cy - nextH / 2;
  refreshShapeBbox(shape);
}

export function connectorSpan(connector: Connector): { start: Vec2; end: Vec2; mid: Vec2 } | null {
  const pts = connectorPath(connector);
  if (!pts || pts.length < 2) return null;
  const start = pts[0]!;
  const end = pts[pts.length - 1]!;
  return { start, end, mid: connectorMid(pts) };
}

export function arrowLabelMaxWidth(length: number): number {
  return Math.max(72, Math.min(200, length * 0.45));
}

export function labelGapAlongLine(
  length: number,
  boxW: number,
  boxH: number,
  ux: number,
  uy: number,
): number {
  const half = (boxW / 2) * Math.abs(ux) + (boxH / 2) * Math.abs(uy);
  return Math.min(length * 0.42, half + 4);
}

export function hitTextTarget(wx: number, wy: number): TextTarget | null {
  const extra = Math.max(16, 22 / scene.camera.scale);
  for (let i = scene.connectors.length - 1; i >= 0; i--) {
    const connector = scene.connectors[i];
    if (!connector) continue;
    const span = connectorSpan(connector);
    if (span && connector.text) {
      const style = resolveTextStyle(connector);
      const wrapW = arrowLabelMaxWidth(Math.hypot(span.end.x - span.start.x, span.end.y - span.start.y));
      const box = layoutStyledText(connector.text, wrapW, style.fontCss, style.list);
      if (
        Math.abs(wx - span.mid.x) <= box.w / 2 + 10 &&
        Math.abs(wy - span.mid.y) <= box.h / 2 + 8
      ) {
        return { bucket: "connectors", id: connector.id };
      }
    }
  }
  const connIndex = hitTestConnectors(scene.connectors, wx, wy, extra);
  if (connIndex >= 0) {
    const connector = scene.connectors[connIndex];
    if (connector) return { bucket: "connectors", id: connector.id };
  }
  for (let i = scene.shapes.length - 1; i >= 0; i--) {
    const shape = scene.shapes[i];
    if (!shape) continue;
    const [x0, y0, x1, y1] = shape.bbox;
    if (
      (wx >= x0 && wy >= y0 && wx <= x1 && wy <= y1) ||
      pointHitsShape(shape, wx, wy, extra)
    ) {
      return { bucket: "shapes", id: shape.id };
    }
  }
  return null;
}

function readText(target: TextTarget): string | undefined {
  if (target.bucket === "shapes") return getShapeById(target.id)?.text;
  return getConnectorById(target.id)?.text;
}

function writeText(target: TextTarget, value: string | undefined): void {
  if (target.bucket === "shapes") {
    const shape = getShapeById(target.id);
    if (shape) {
      if (value) shape.text = value;
      else delete shape.text;
      fitTextShape(shape);
    }
    return;
  }
  const connector = getConnectorById(target.id);
  if (!connector) return;
  if (value) connector.text = value;
  else delete connector.text;
}

function snapshotTarget(target: TextTarget) {
  if (target.bucket === "shapes") {
    const shape = getShapeById(target.id);
    return shape
      ? { bucket: "shapes" as const, value: JSON.parse(JSON.stringify(shape)) as Shape }
      : null;
  }
  const connector = getConnectorById(target.id);
  return connector
    ? { bucket: "connectors" as const, value: JSON.parse(JSON.stringify(connector)) as Connector }
    : null;
}

function applyEditorStyle(textarea: HTMLTextAreaElement, host: Shape | Connector, scale: number): void {
  const style = resolveTextStyle(host);
  textarea.style.fontFamily = TEXT_FONT;
  textarea.style.fontSize = `${style.fontSize * scale}px`;
  textarea.style.fontWeight = style.bold ? "700" : "600";
  textarea.style.fontStyle = style.italic ? "italic" : "normal";
  textarea.style.color = style.color;
  textarea.style.textAlign = style.align;
  textarea.style.textDecoration = style.underline ? "underline" : "none";
  textarea.style.lineHeight = "1.25";
}

function layoutEditor(): void {
  if (!session) return;
  const { target, textarea } = session;
  const scale = scene.camera.scale;
  if (target.bucket === "shapes") {
    const shape = getShapeById(target.id);
    if (!shape) return;
    const local = shapeLocalRect(shape);
    const c = shapeCenter(shape);
    const screen = toScreen(c.x, c.y);
    const isArrow = shape.kind === "arrow";
    textarea.dataset.kind = isArrow ? "arrow" : "shape";
    textarea.style.left = `${screen.x}px`;
    textarea.style.top = `${screen.y}px`;
    textarea.style.transform = `translate(-50%, -50%) rotate(${rotationOf(shape)}rad)`;
    applyEditorStyle(textarea, shape, scale);
    textarea.style.width = `${Math.max(80, (isArrow ? 160 : local.w * 0.82) * scale)}px`;
  } else {
    const connector = getConnectorById(target.id);
    if (!connector) return;
    const span = connectorSpan(connector);
    if (!span) return;
    const screen = toScreen(span.mid.x, span.mid.y);
    textarea.dataset.kind = "arrow";
    textarea.style.left = `${screen.x}px`;
    textarea.style.top = `${screen.y}px`;
    textarea.style.transform = "translate(-50%, -50%)";
    applyEditorStyle(textarea, connector, scale);
    const len = Math.hypot(span.end.x - span.start.x, span.end.y - span.start.y);
    textarea.style.width = `${Math.max(96, arrowLabelMaxWidth(len) * scale)}px`;
  }
  textarea.style.height = "0px";
  textarea.style.height = `${Math.max(textarea.scrollHeight, 8)}px`;
}

function onEditorInput(): void {
  if (session?.target.bucket === "shapes") {
    const shape = getShapeById(session.target.id);
    if (shape) {
      fitTextShape(shape, session.textarea.value);
      markPaperDirty();
    }
  }
  layoutEditor();
}

function editingHost(): Shape | Connector | null {
  if (!session) return null;
  if (session.target.bucket === "shapes") return getShapeById(session.target.id) ?? null;
  return getConnectorById(session.target.id) ?? null;
}

function toggleEditingMark(field: "bold" | "italic" | "underline"): void {
  const host = editingHost();
  if (!host) return;
  const before = snapshotTarget(session!.target);
  const current = resolveTextStyle(host);
  host.textStyle = { ...host.textStyle, [field]: !current[field] };
  if (session?.target.bucket === "shapes") {
    const shape = getShapeById(session.target.id);
    if (shape) fitTextShape(shape, session.textarea.value);
  }
  const after = snapshotTarget(session!.target);
  if (before && after) pushOp({ type: "mutate", before: [before], after: [after] });
  markPaperDirty();
  markSelectionChanged();
  layoutEditor();
}

function onEditorKey(event: KeyboardEvent): void {
  event.stopPropagation();
  const meta = event.metaKey || event.ctrlKey;
  if (meta && (event.code === "KeyB" || event.code === "KeyI" || event.code === "KeyU")) {
    event.preventDefault();
    toggleEditingMark(event.code === "KeyB" ? "bold" : event.code === "KeyI" ? "italic" : "underline");
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    cancelTextEdit();
    return;
  }
  if (event.key === "Enter" && !event.shiftKey && session && enterCommitsHost(session.target)) {
    event.preventDefault();
    commitTextEdit();
  }
}

function finish(commit: boolean): void {
  if (!session || closing) return;
  closing = true;
  const current = session;
  const value = current.textarea.value.replace(/\s+$/g, "").replace(/^\s+/, "");
  current.textarea.removeEventListener("input", onEditorInput);
  current.textarea.removeEventListener("keydown", onEditorKey);
  current.textarea.removeEventListener("blur", onEditorBlur);
  current.textarea.remove();
  session = null;
  scene.editingId = null;
  closing = false;

  if (commit) {
    const next = value.length > 0 ? value : undefined;
    if (next !== current.before) {
      const before = snapshotTarget(current.target);
      writeText(current.target, next);
      const after = snapshotTarget(current.target);
      if (before && after) pushOp({ type: "mutate", before: [before], after: [after] });
    }
  }
  markPaperDirty();
}

function onEditorBlur(): void {
  window.setTimeout(() => {
    if (!session) return;
    const active = document.activeElement;
    if (active instanceof Element && active.closest("[data-selection-bar]")) {
      session.textarea.focus();
      return;
    }
    commitTextEdit();
  }, 0);
}

export function commitTextEdit(): void {
  finish(true);
}

export function cancelTextEdit(): void {
  finish(false);
}

export function disposeTextEdit(): void {
  finish(false);
}

export function beginTextEdit(host: HTMLElement, target: TextTarget): boolean {
  if (session && session.target.id === target.id) return true;
  commitTextEdit();
  const exists =
    target.bucket === "shapes" ? getShapeById(target.id) : getConnectorById(target.id);
  if (!exists) return false;
  setSelection([target.id]);

  const textarea = document.createElement("textarea");
  textarea.className = "canvasTextEdit";
  textarea.spellcheck = false;
  textarea.rows = 1;
  textarea.value = readText(target) ?? "";
  textarea.setAttribute("aria-label", "Edit text");
  host.appendChild(textarea);

  session = {
    target,
    before: readText(target),
    textarea,
    host,
  };
  scene.editingId = target.id;
  textarea.addEventListener("input", onEditorInput);
  textarea.addEventListener("keydown", onEditorKey);
  textarea.addEventListener("blur", onEditorBlur);
  layoutEditor();
  textarea.focus();
  textarea.select();
  markPaperDirty();
  return true;
}

export function beginTextEditAt(host: HTMLElement, wx: number, wy: number): boolean {
  const target = hitTextTarget(wx, wy);
  if (target) return beginTextEdit(host, target);
  return false;
}

export function insertFreeText(host: HTMLElement, wx: number, wy: number): boolean {
  const { color, nibSize } = useUI.getState();
  const box = placeBoxFor("text");
  const shape = createShapeFromBox(
    "text",
    wx - box.w / 2,
    wy - box.h / 2,
    wx + box.w / 2,
    wy + box.h / 2,
    color,
    nibSize,
    false,
  );
  if (!shape) return false;
  shape.text = "";
  scene.shapes.push(shape);
  adoptIntoFrames();
  refreshShapeBbox(shape);
  pushOp({ type: "add", item: { bucket: "shapes", value: shape } });
  markPaperDirty();
  return beginTextEdit(host, { bucket: "shapes", id: shape.id });
}
