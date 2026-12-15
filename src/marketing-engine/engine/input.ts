import { clampZoom, panBy, toWorld, zoomAt } from "./camera";
import { noteInteraction } from "./frame";
import { arrowMinWorld, placeBoxFor } from "./placeSize";
import { applyRedo, applyUndo } from "./commands";
import { pushOp } from "./history";
import { hitTestConnectors, hitTestShapes, hitTestStrokes } from "./hit";
import { attachPoint, isBindableShape, pointHitsShape, resolveBindEnd } from "./recognize";
import { normalizeAngle, polylineLength, snapAngle, unwrapAngle } from "./geom";
import { strokeBboxPad } from "./inkStyle";
import { clearWetCanvas, getViewportSize, paintCommittedStroke } from "./render";
import { spatialInsertBox } from "./spatial";
import { isLocked } from "./element";
import { splitStrokeAt } from "./ink";
import { adoptIntoFrames, bringForward, sendBack, zoomToSelection } from "./layout";
import { fitToContent } from "./camera";
import { openDocumentFile, saveDocumentFile } from "./persist";
import {
  beginTextEdit,
  beginTextEditAt,
  commitTextEdit,
  disposeTextEdit,
  insertFreeText,
  isTextEditing,
} from "./text";
import {
  computeBbox,
  markCameraChanged,
  markPaperDirty,
  markSelectionChanged,
  markWetDirty,
  newStrokeId,
  scene,
  getShapeById,
} from "./scene";
import {
  applyArrowBend,
  applyEndpoint,
  boxFromHandle,
  clearSelection,
  copySelection,
  cutSelection,
  deleteSelection,
  duplicateSelection,
  handleAnchor,
  handleAt,
  hitsSelection,
  isSelected,
  pasteClipboard,
  pasteFromPayload,
  pasteTextAsShape,
  resizeCursor,
  rotateSelection,
  restoreSnapshot,
  selectionFrame,
  selectionScaleBox,
  selectionIsLocked,
  frameToLocal,
  rotateHandlePos,
  scaleSelection,
  selectAll,
  selectInLasso,
  selectInRect,
  selectedMoveParts,
  selectedShapes,
  setSelection,
  snapshotByIds,
  snapshotSelection,
  translateSelection,
  type Handle,
} from "./selection";
import { enterGroupAt, expandToGroups, groupSelection, ungroupSelection } from "./groups";
import { defaultCurveBend } from "./connectors";
import { clearQuickAdd, currentQuickAdd, isPortDragging, linkShapes, promoteStroke, setHoverShape } from "./connect";
import { clearGuides, setGuides, snapBoxToPeers } from "./guides";
import { archStampOrigin, shapeOrigin, snapMoveFromOrigin } from "./snap";
import { internShapeImages } from "./imageIntern";
import {
  commitImage,
  createImageShape,
  imageSize,
  pruneImageCache,
  readImageFile,
  rememberImageBlob,
} from "./images";
import { createShapeFromBox, isShapeTool } from "./shapes";
import {
  MIN_INK_SAMPLE_PX,
  coalescedSamples,
  interpolateScreenGaps,
  isAppleTouchDevice,
  predictedEvents,
  sampleFromPointer,
  sampleFromTouch,
  shouldFeedTouchSample,
  shouldSkipDuplicateSample,
  type SampleSource,
  type StylusTouchLike,
} from "./ink";
import {
  appendLaserTrail,
  beginLaserTrail,
  clearLaserTrails,
  endLaserTrail,
} from "./laser";
import type { Point, SceneItem, ShapeKind, StampKind, Vec2 } from "./types";
import { flyoutDigitIndex, isTypingTarget, toolFromCode } from "../shortcuts";
import { noteRecent } from "../ui/arch/recent";
import { isShapeGroupTool, SELECT_MODES, SHAPE_GROUP, useUI } from "../ui/store";

const PALM_GRACE_MS = 700;

function minSamplePx(): number {
  try {
    return window.matchMedia("(pointer: coarse)").matches ? 0.9 : 0.45;
  } catch {
    return 0.45;
  }
}
const PEN_ERASER_BUTTON = 32;
const PEN_BARREL_BUTTON = 2;
const MARQUEE_MIN = 4;
const TAP_MAX_MS = 450;
const TAP_SLOP_PX = 18;

type Tracked = { x: number; y: number; type: string };

type Pinch = {
  startDist: number;
  startScale: number;
  startWorldX: number;
  startWorldY: number;
};

type MovePart = { id: string; bucket: "shapes" | "strokes" | "connectors" };

type TouchChord = {
  startedAt: number;
  maxTouches: number;
  origins: Map<number, { x: number; y: number }>;
  moved: boolean;
  blockedByPen: boolean;
};

type Gesture =
  | { kind: "idle" }
  | {
      kind: "draw";
      pointerId: number;
      lastSx: number;
      lastSy: number;
      prevSx?: number;
      prevSy?: number;
      lastFrom?: SampleSource;
      lastP: number;
      lastT: number;
      lastAlt?: number;
      lastAz?: number;
    }
  | { kind: "laser"; pointerId: number; lastSx: number; lastSy: number }
  | { kind: "arrow"; pointerId: number; downSx: number; downSy: number }
  | {
      kind: "erase";
      pointerId: number;
      lastSx: number;
      lastSy: number;
      removed: { index: number; item: SceneItem }[];
      splitIds: Set<string>;
    }
  | { kind: "pan"; pointerId: number; lastX: number; lastY: number }
  | { kind: "pinch"; pinch: Pinch }
  | {
      kind: "create";
      pointerId: number;
      tool: ShapeKind;
      x0: number;
      y0: number;
    }
  | {
      kind: "move";
      pointerId: number;
      lastX: number;
      lastY: number;
      dx: number;
      dy: number;
      rawDx: number;
      rawDy: number;
      origin: { x: number; y: number } | null;
      parts: MovePart[];
      duplicatedIds: string[] | null;
    }
  | {
      kind: "bend";
      pointerId: number;
      before: SceneItem[];
    }
  | {
      kind: "endpoint";
      pointerId: number;
      which: "from" | "to";
      before: SceneItem[];
    }
  | {
      kind: "resize";
      pointerId: number;
      handle: Exclude<Handle, "rotate" | "delete" | "edit" | "bend" | "from" | "to">;
      startBox: { x: number; y: number; w: number; h: number };
      cx: number;
      cy: number;
      angle: number;
      offsetX: number;
      offsetY: number;
      before: SceneItem[];
    }
  | {
      kind: "rotate";
      pointerId: number;
      cx: number;
      cy: number;
      startW: number;
      startH: number;
      startPointerAngle: number;
      startFrameAngle: number;
      pointerAngle: number;
      lastWx: number;
      lastWy: number;
      before: SceneItem[];
    }
  | {
      kind: "marquee";
      pointerId: number;
      x0: number;
      y0: number;
      additive: boolean;
    }
  | {
      kind: "lasso";
      pointerId: number;
      additive: boolean;
      lastSx: number;
      lastSy: number;
    };

/** Screen travel that turns an arrow press into a drag. Less than this arms a two-click arrow. */
const ARROW_DRAG_PX = 6;

/** Ports and the quick-add popup handle their own events; the canvas must not capture them. */
export function fromOverlay(event: { target: EventTarget | null }): boolean {
  const target = event.target as { closest?: (selector: string) => unknown } | null;
  return typeof target?.closest === "function" && Boolean(target.closest("[data-ic-overlay]"));
}

function localPoint(
  el: HTMLElement,
  e: { clientX: number; clientY: number },
): { x: number; y: number } {
  const rect = el.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function firstTwo(pointers: Map<number, Tracked>): [Tracked, Tracked] | null {
  if (pointers.size < 2) return null;
  const iter = pointers.values();
  const a = iter.next().value;
  const b = iter.next().value;
  if (!a || !b) return null;
  return [a, b];
}

function hardwareErase(event: PointerEvent): boolean {
  if (event.pointerType !== "pen") return false;
  return (
    (event.buttons & PEN_ERASER_BUTTON) !== 0 ||
    (event.buttons & PEN_BARREL_BUTTON) !== 0
  );
}

function eraserRadius(): number {
  return Math.max(8, 14 / scene.camera.scale);
}

function dropFromSelection(id: string): void {
  if (!scene.selectedIds.includes(id)) return;
  scene.selectedIds = scene.selectedIds.filter((existing) => existing !== id);
  markSelectionChanged();
}

/**
 * All pointer handling. Mutates the scene store and sets dirty flags — never paints.
 */
export function placeArchStamp(kind: StampKind, wx: number, wy: number): void {
  const ui = useUI.getState();
  const box = placeBoxFor("stamp", { stampStyle: "arch" });
  const shape = createShapeFromBox(
    "stamp",
    wx - box.w / 2,
    wy - box.h / 2,
    wx + box.w / 2,
    wy + box.h / 2,
    ui.color,
    ui.nibSize,
    false,
    { stamp: kind, stampStyle: "arch", fill: ui.fill || "tint" },
  );
  if (!shape) return;
  scene.shapes.push(shape);
  adoptIntoFrames();
  setSelection([shape.id]);
  pushOp({ type: "add", item: { bucket: "shapes", value: shape } });
  markPaperDirty();
  useUI.getState().setStamp(kind);
  noteRecent(kind);
  if (!useUI.getState().toolLocked) useUI.getState().setTool("select");
  useUI.getState().collapseTransientPanel();
}

export type BindInputOpts = {
  windowKeys?: boolean;
};

export function bindInput(el: HTMLElement, opts?: BindInputOpts): () => void {
  const windowKeys = opts?.windowKeys ?? true;
  const pointers = new Map<number, Tracked>();
  let gesture: Gesture = { kind: "idle" };
  let penDown = false;
  let palmBlockUntil = 0;
  let spaceHeld = false;
  let shiftHeld = false;
  let altHeld = false;
  let chord: TouchChord | null = null;
  const stylusTouchIds = new Set<number>();
  let lastTap = { t: 0, x: 0, y: 0 };
  let suppressTap = false;
  let ignoreTextUntil = 0;
  /** First click of the two-click arrow. `bind` is set when it landed on a shape. */
  let arrowStart: { x: number; y: number; bind: { id: string; point: Vec2 } | null } | null = null;
  let longPressTimer = 0;
  let longPressOrigin: { x: number; y: number } | null = null;

  const cancelLongPress = (): void => {
    if (longPressTimer) window.clearTimeout(longPressTimer);
    longPressTimer = 0;
    longPressOrigin = null;
  };

  const scheduleLongPress = (sx: number, sy: number): void => {
    cancelLongPress();
    const coarse =
      typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
    if (!coarse) return;
    longPressOrigin = { x: sx, y: sy };
    longPressTimer = window.setTimeout(() => {
      longPressTimer = 0;
      abortOneFinger();
      gesture = { kind: "idle" };
      openContext(sx, sy);
    }, 520);
  };

  /** Live line-of-sight anchor on a bound shape, matching what connectorEnds will resolve. */
  const anchorToward = (id: string, toward: Vec2): Vec2 | null => {
    const shape = scene.shapes.find((s) => s.id === id);
    return shape ? attachPoint(shape, toward.x, toward.y) : null;
  };

  const clearArrowBind = (): void => {
    scene.draftBind = null;
  };

  const resetArrowAim = (): void => {
    arrowStart = null;
    scene.draftShape = null;
    clearArrowBind();
    markWetDirty();
  };

  const isDoubleTap = (sx: number, sy: number): boolean =>
    performance.now() - lastTap.t < 380 && Math.hypot(sx - lastTap.x, sy - lastTap.y) < 16;

  const noteTap = (sx: number, sy: number): void => {
    lastTap = { t: performance.now(), x: sx, y: sy };
  };

  const finishPlacement = (): void => {
    const ui = useUI.getState();
    if (ui.tool !== "arrow" && !ui.toolLocked) ui.setTool("select");
    lastTap = { t: 0, x: 0, y: 0 };
    suppressTap = true;
    ignoreTextUntil = performance.now() + 400;
  };

  const touchCount = (): number =>
    [...pointers.values()].filter((p) => p.type === "touch").length;

  const beginMultiTouch = (pointerId: number, x: number, y: number): void => {
    if (!chord) {
      chord = {
        startedAt: performance.now(),
        maxTouches: touchCount(),
        origins: new Map(),
        moved: false,
        blockedByPen: penDown,
      };
      for (const [id, pointer] of pointers) {
        if (pointer.type === "touch") chord.origins.set(id, { x: pointer.x, y: pointer.y });
      }
    } else {
      chord.origins.set(pointerId, { x, y });
      chord.maxTouches = Math.max(chord.maxTouches, touchCount());
      if (penDown) chord.blockedByPen = true;
    }
  };

  const markChordMove = (pointerId: number, x: number, y: number): void => {
    if (!chord) return;
    const origin = chord.origins.get(pointerId);
    if (!origin) return;
    if (Math.hypot(x - origin.x, y - origin.y) > TAP_SLOP_PX) chord.moved = true;
  };

  const finishTouchChord = (): void => {
    if (!chord || touchCount() > 0) return;
    const { maxTouches, moved, blockedByPen, startedAt } = chord;
    chord = null;
    if (blockedByPen || moved) return;
    if (performance.now() - startedAt > TAP_MAX_MS) return;
    if (maxTouches === 2) applyUndo();
    else if (maxTouches === 3) applyRedo();
  };

  const isPalmRejected = (event: PointerEvent): boolean => {
    if (event.pointerType !== "touch") return false;
    return penDown || performance.now() < palmBlockUntil;
  };

  const beginPinch = (): void => {
    const pts = firstTwo(pointers);
    if (!pts) return;
    const [a, b] = pts;
    const cx = (a.x + b.x) / 2;
    const cy = (a.y + b.y) / 2;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    if (dist < 1) return;
    const world = toWorld(cx, cy);
    gesture = {
      kind: "pinch",
      pinch: {
        startDist: dist,
        startScale: scene.camera.scale,
        startWorldX: world.x,
        startWorldY: world.y,
      },
    };
    el.style.cursor = "grabbing";
  };

  const appendDrawSample = (
    point: Point,
    sx: number,
    sy: number,
    source: SampleSource,
  ): void => {
    if (gesture.kind !== "draw") return;
    if (!scene.wetStroke) return;
    if (
      source !== "touch" &&
      gesture.lastFrom === "touch" &&
      shouldSkipDuplicateSample(gesture.lastSx, gesture.lastSy, sx, sy)
    ) {
      return;
    }
    const hasPoints = scene.wetStroke.points.length > 0;
    if (hasPoints && Math.hypot(sx - gesture.lastSx, sy - gesture.lastSy) < MIN_INK_SAMPLE_PX) {
      return;
    }

    const t = point.t ?? performance.now();
    const extras = hasPoints
      ? interpolateScreenGaps(
          gesture.prevSx !== undefined && gesture.prevSy !== undefined
            ? {
                sx: gesture.prevSx,
                sy: gesture.prevSy,
                p: gesture.lastP,
                t: gesture.lastT,
                alt: gesture.lastAlt,
                az: gesture.lastAz,
              }
            : null,
          {
            sx: gesture.lastSx,
            sy: gesture.lastSy,
            p: gesture.lastP,
            t: gesture.lastT,
            alt: gesture.lastAlt,
            az: gesture.lastAz,
          },
          { sx, sy, p: point.p, t, alt: point.alt, az: point.az },
        )
      : [];

    const pushWorld = (wx: number, wy: number, sample: Point): void => {
      scene.wetStroke?.points.push({ ...sample, x: wx, y: wy });
    };

    for (const extra of extras) {
      const world = toWorld(extra.sx, extra.sy);
      pushWorld(world.x, world.y, {
        x: world.x,
        y: world.y,
        p: extra.p,
        t: extra.t,
        alt: extra.alt,
        az: extra.az,
      });
    }
    pushWorld(point.x, point.y, point);

    if (hasPoints) {
      gesture.prevSx = gesture.lastSx;
      gesture.prevSy = gesture.lastSy;
    }
    gesture.lastSx = sx;
    gesture.lastSy = sy;
    gesture.lastFrom = source;
    gesture.lastP = point.p;
    gesture.lastT = t;
    gesture.lastAlt = point.alt;
    gesture.lastAz = point.az;
    markWetDirty();
  };

  const appendPointerSamples = (event: PointerEvent, source: SampleSource): void => {
    for (const sample of coalescedSamples(event)) {
      const p = localPoint(el, sample);
      appendDrawSample(sampleFromPointer(sample, p.x, p.y), p.x, p.y, source);
    }
  };

  const setPredictedTip = (event: PointerEvent): void => {
    if (gesture.kind !== "draw") return;
    const next: Point[] = [];
    for (const sample of predictedEvents(event)) {
      const local = localPoint(el, sample);
      next.push(sampleFromPointer(sample, local.x, local.y));
    }
    scene.wetPredicted = next;
    markWetDirty();
  };

  const startDraw = (
    point: Point,
    screen: { x: number; y: number },
    pointerId: number,
    source: SampleSource,
  ): void => {
    const ui = useUI.getState();
    if (arrowStart || scene.draftShape || scene.draftBind) resetArrowAim();
    scene.wetPredicted = [];
    scene.wetStroke = {
      id: newStrokeId(),
      color: ui.color,
      size: ui.nibSize,
      lineStyle: ui.lineStyle,
      points: [],
      bbox: [0, 0, 0, 0],
    };
    gesture = {
      kind: "draw",
      pointerId,
      lastSx: screen.x,
      lastSy: screen.y,
      lastP: point.p,
      lastT: point.t ?? performance.now(),
      lastAlt: point.alt,
      lastAz: point.az,
    };
    appendDrawSample(point, screen.x, screen.y, source);
  };

  const commitDraw = (): void => {
    const wet = scene.wetStroke;
    if (!wet || wet.points.length === 0) {
      scene.wetStroke = null;
      scene.wetPredicted = [];
      clearWetCanvas();
      gesture = { kind: "idle" };
      return;
    }
    wet.bbox = computeBbox(wet.points, strokeBboxPad(wet));
    if (promoteStroke(wet.points)) {
      scene.wetStroke = null;
      scene.wetPredicted = [];
      clearWetCanvas();
      gesture = { kind: "idle" };
      return;
    }
    const ui = useUI.getState();
    scene.strokes.push(wet);
    spatialInsertBox(wet.id, wet.bbox);
    paintCommittedStroke(wet);
    scene.wetStroke = null;
    scene.wetPredicted = [];
    clearWetCanvas();
    pushOp({ type: "add", item: { bucket: "strokes", value: wet } });
    ui.noteSessionStroke();
    gesture = { kind: "idle" };
  };

  const discardDraw = (): void => {
    scene.wetStroke = null;
    scene.wetPredicted = [];
    markWetDirty();
    gesture = { kind: "idle" };
  };

  const eraseAt = (
    sx: number,
    sy: number,
    removed: { index: number; item: SceneItem }[],
  ): void => {
    const world = toWorld(sx, sy);
    const extra = eraserRadius();

    const connIndex = hitTestConnectors(scene.connectors, world.x, world.y, extra);
    if (connIndex >= 0) {
      const connector = scene.connectors[connIndex];
      if (connector) {
        scene.connectors.splice(connIndex, 1);
        dropFromSelection(connector.id);
        removed.push({ index: connIndex, item: { bucket: "connectors", value: connector } });
        markPaperDirty();
      }
      return;
    }

    const shapeIndex = hitTestShapes(scene.shapes, world.x, world.y, extra);
    if (shapeIndex >= 0) {
      const shape = scene.shapes[shapeIndex];
      if (shape) {
        scene.shapes.splice(shapeIndex, 1);
        dropFromSelection(shape.id);
        removed.push({ index: shapeIndex, item: { bucket: "shapes", value: shape } });
        for (let i = scene.connectors.length - 1; i >= 0; i--) {
          const connector = scene.connectors[i];
          if (!connector) continue;
          if (connector.fromId === shape.id || connector.toId === shape.id) {
            scene.connectors.splice(i, 1);
            dropFromSelection(connector.id);
            removed.push({ index: i, item: { bucket: "connectors", value: connector } });
          }
        }
        markPaperDirty();
      }
      return;
    }

    const index = hitTestStrokes(scene.strokes, world.x, world.y, extra);
    if (index < 0) return;
    const stroke = scene.strokes[index];
    if (!stroke) return;
    if (useUI.getState().eraserMode === "part") {
      if (gesture.kind === "erase" && gesture.splitIds.has(stroke.id)) return;
      const parts = splitStrokeAt(stroke, world.x, world.y, extra);
      if (!parts) return;
      if (gesture.kind === "erase") gesture.splitIds.add(stroke.id);
      const before = [{ bucket: "strokes" as const, value: structuredClone(stroke) }];
      scene.strokes.splice(index, 1, ...parts);
      pushOp({
        type: "mutate",
        before,
        after: parts.map((value) => ({ bucket: "strokes" as const, value })),
      });
      markPaperDirty();
      return;
    }
    scene.strokes.splice(index, 1);
    dropFromSelection(stroke.id);
    removed.push({ index, item: { bucket: "strokes", value: stroke } });
    markPaperDirty();
  };

  const finishErase = (): void => {
    if (gesture.kind === "erase" && gesture.removed.length > 0) {
      pushOp({ type: "erase", entries: gesture.removed });
      pruneImageCache();
    }
    gesture = { kind: "idle" };
  };

  const hitSelectable = (
    wx: number,
    wy: number,
  ): { bucket: "shapes" | "strokes" | "connectors"; id: string } | null => {
    const extra = Math.max(14, 18 / scene.camera.scale);
    for (let i = scene.shapes.length - 1; i >= 0; i--) {
      const shape = scene.shapes[i];
      if (!shape || shape.kind === "frame" || isLocked(shape)) continue;
      const [x0, y0, x1, y1] = shape.bbox;
      const inBbox = wx >= x0 && wy >= y0 && wx <= x1 && wy <= y1;
      if (inBbox || pointHitsShape(shape, wx, wy, extra)) {
        return { bucket: "shapes", id: shape.id };
      }
    }
    const strokeIndex = hitTestStrokes(scene.strokes, wx, wy, extra);
    const stroke = strokeIndex >= 0 ? scene.strokes[strokeIndex] : undefined;
    if (stroke && !isLocked(stroke)) return { bucket: "strokes", id: stroke.id };
    const connIndex = hitTestConnectors(scene.connectors, wx, wy, extra);
    const connector = connIndex >= 0 ? scene.connectors[connIndex] : undefined;
    if (connector && !isLocked(connector)) return { bucket: "connectors", id: connector.id };
    for (let i = scene.shapes.length - 1; i >= 0; i--) {
      const shape = scene.shapes[i];
      if (!shape || shape.kind !== "frame") continue;
      if (pointHitsShape(shape, wx, wy, extra)) return { bucket: "shapes", id: shape.id };
    }
    return null;
  };

  const beginDragSelection = (
    wx: number,
    wy: number,
    pointerId: number,
    duplicate: boolean,
  ): void => {
    let duplicatedIds: string[] | null = null;
    if (duplicate) {
      const added = duplicateSelection(0, 0, false);
      if (added.length > 0) duplicatedIds = added.map((item) => item.value.id);
    }
    let origin: { x: number; y: number } | null = null;
    for (const id of scene.selectedIds) {
      const shape = getShapeById(id);
      if (!shape) continue;
      origin = shapeOrigin(shape) ?? archStampOrigin(shape);
      if (origin) break;
    }
    gesture = {
      kind: "move",
      pointerId,
      lastX: wx,
      lastY: wy,
      dx: 0,
      dy: 0,
      rawDx: 0,
      rawDy: 0,
      origin,
      parts: selectedMoveParts(0, 0).map(({ id, bucket }) => ({ id, bucket })),
      duplicatedIds,
    };
    el.style.cursor = "move";
    markPaperDirty();
  };

  const grabExisting = (
    wx: number,
    wy: number,
    pointerId: number,
    additive: boolean,
    duplicate: boolean,
  ): boolean => {
    const handle = handleAt(wx, wy, scene.camera.scale);
    if (handle === "delete" && scene.selectedIds.length > 0) {
      deleteSelection();
      return true;
    }
    if (handle === "edit" && scene.selectedIds.length > 0) {
      const ui = useUI.getState();
      ui.setSelectionEditOpen(!ui.selectionEditOpen);
      return true;
    }
    if (handle === "rotate" && scene.selectedIds.length > 0) {
      startRotate(wx, wy, pointerId);
      return true;
    }
    if (handle === "bend" && scene.selectedIds.length > 0) {
      startBend(wx, wy, pointerId);
      return true;
    }
    if ((handle === "from" || handle === "to") && scene.selectedIds.length > 0) {
      startEndpoint(handle, wx, wy, pointerId);
      return true;
    }
    if (handle && handle !== "rotate" && handle !== "delete" && handle !== "edit" && handle !== "bend" && handle !== "from" && handle !== "to" && scene.selectedIds.length > 0) {
      if (selectionIsLocked()) return true;
      startResize(handle, wx, wy, pointerId);
      return true;
    }

    const hit = hitSelectable(wx, wy);
    if (hit) {
      const picked = expandToGroups([hit.id]);
      if (additive) {
        setSelection(picked, true);
        if (!isSelected(hit.id)) return true;
      } else if (!isSelected(hit.id)) {
        setSelection(picked);
      }
      beginDragSelection(wx, wy, pointerId, duplicate);
      return true;
    }

    if (!additive && hitsSelection(wx, wy, scene.camera.scale)) {
      beginDragSelection(wx, wy, pointerId, duplicate);
      return true;
    }

    return false;
  };

  const shapeExtras = () => {
    const ui = useUI.getState();
    return {
      fill: ui.fill,
      stamp: ui.stamp,
      stampStyle: ui.drawMode === "arch" ? ("arch" as const) : undefined,
      snap: !altHeld,
      route: ui.connectorRoute,
      src: ui.pendingImage?.src,
      naturalW: ui.pendingImage?.naturalW,
      naturalH: ui.pendingImage?.naturalH,
    };
  };

  const previewArrowEnd = (wx: number, wy: number): void => {
    if (!arrowStart) return;
    const ui = useUI.getState();
    const aim = arrowStart;
    const hit = resolveBindEnd(scene.shapes, wx, wy, aim.bind?.id);
    const start = aim.bind ? (anchorToward(aim.bind.id, hit?.point ?? { x: wx, y: wy }) ?? aim) : aim;
    const prev = scene.draftBind;
    // Hold the entry timestamp while the target is unchanged so the snap eases once.
    const held = hit && prev?.to?.id === hit.id ? prev.toEnteredAt : undefined;
    scene.draftBind = {
      from: aim.bind ? { id: aim.bind.id, point: start } : undefined,
      to: hit ? { id: hit.id, point: hit.point } : undefined,
      rawEnd: { x: wx, y: wy },
      toEnteredAt: hit ? (held ?? performance.now()) : undefined,
    };
    scene.draftShape = createShapeFromBox(
      "arrow",
      start.x,
      start.y,
      wx,
      wy,
      ui.color,
      ui.nibSize,
      shiftHeld,
      shapeExtras(),
    );
    markWetDirty();
  };

  const commitArrow = (
    from: { x: number; y: number; bind: { id: string; point: Vec2 } | null },
    endPoint: Vec2,
    endBind: { id: string; point: Vec2 } | null,
  ): boolean => {
    if (from.bind && endBind && from.bind.id === endBind.id) return false;
    const end = endBind ? endBind.point : endPoint;
    const start = from.bind ? (anchorToward(from.bind.id, end) ?? from) : from;
    // Two bound shapes may legitimately sit closer than the free-draw minimum.
    const bothBound = Boolean(from.bind && endBind);
    if (!bothBound && Math.hypot(end.x - start.x, end.y - start.y) < arrowMinWorld()) return false;
    const ui = useUI.getState();
    const ends = ui.connectorEnds;
    const style = {
      color: ui.color,
      size: ui.nibSize,
      dashed: ui.connectorDashed,
      startArrow: ends === "both" ? ("arrow" as const) : ("none" as const),
      endArrow: ends === "none" ? ("none" as const) : ("arrow" as const),
    };
    const item: SceneItem = {
      bucket: "connectors",
      value:
        bothBound && from.bind && endBind
          ? {
              id: newStrokeId(),
              // Same record a port drag writes: both sides face each other and follow their shapes.
              fromId: from.bind.id,
              toId: endBind.id,
              fromSide: null,
              toSide: null,
              route: "z",
              ...style,
            }
          : {
              id: newStrokeId(),
              // Bound ends omit coordinates so connectorEnds re-resolves them as shapes move.
              fromId: from.bind?.id,
              toId: endBind?.id,
              start: from.bind ? undefined : { x: start.x, y: start.y },
              end: endBind ? undefined : end,
              route: ui.connectorRoute,
              bend:
                ui.connectorRoute === "curve"
                  ? defaultCurveBend({ x: start.x, y: start.y }, end)
                  : undefined,
              ...style,
            },
    };
    scene.connectors.push(item.value);
    pushOp({ type: "add", item });
    setSelection([item.value.id]);
    markPaperDirty();
    return true;
  };

  const onArrowClick = (wx: number, wy: number): void => {
    if (!arrowStart) {
      const hit = resolveBindEnd(scene.shapes, wx, wy);
      arrowStart = {
        x: hit?.point.x ?? wx,
        y: hit?.point.y ?? wy,
        bind: hit ? { id: hit.id, point: hit.point } : null,
      };
      scene.draftBind = hit ? { from: { id: hit.id, point: hit.point } } : null;
      scene.draftShape = null;
      markWetDirty();
      return;
    }
    const endHit = resolveBindEnd(scene.shapes, wx, wy, arrowStart.bind?.id);
    const endBind = endHit ? { id: endHit.id, point: endHit.point } : null;
    if (!commitArrow(arrowStart, { x: wx, y: wy }, endBind)) return;
    resetArrowAim();
    finishPlacement();
  };

  const startCreate = (tool: ShapeKind, wx: number, wy: number, pointerId: number): void => {
    gesture = { kind: "create", pointerId, tool, x0: wx, y0: wy };
    const ui = useUI.getState();
    scene.draftShape = createShapeFromBox(
      tool,
      wx,
      wy,
      wx + 8,
      wy + 8,
      ui.color,
      ui.nibSize,
      shiftHeld,
      shapeExtras(),
    );
    markWetDirty();
  };

  const updateCreate = (wx: number, wy: number): void => {
    if (gesture.kind !== "create") return;
    const ui = useUI.getState();
    scene.draftShape = createShapeFromBox(
      gesture.tool,
      gesture.x0,
      gesture.y0,
      wx,
      wy,
      ui.color,
      ui.nibSize,
      shiftHeld,
      shapeExtras(),
    );
    markWetDirty();
  };

  const commitCreate = (wx: number, wy: number): void => {
    if (gesture.kind !== "create") return;
    const ui = useUI.getState();
    const tool = gesture.tool;
    const x0 = gesture.x0;
    const y0 = gesture.y0;
    scene.draftShape = null;
    markWetDirty();

    const shape = createShapeFromBox(
      tool,
      x0,
      y0,
      wx,
      wy,
      ui.color,
      ui.nibSize,
      shiftHeld,
      shapeExtras(),
    );
    if (!shape) {
      gesture = { kind: "idle" };
      return;
    }
    scene.shapes.push(shape);
    adoptIntoFrames();
    setSelection([shape.id]);
    if (tool === "image") {
      internShapeImages(shape);
      const blob = useUI.getState().pendingImage?.blob;
      if (blob) rememberImageBlob(shape.id, blob);
      useUI.getState().setPendingImage(null);
    }
    finishPlacement();
    pushOp({ type: "add", item: { bucket: "shapes", value: shape } });
    markPaperDirty();
    gesture = { kind: "idle" };
  };

  const updateMove = (wx: number, wy: number): void => {
    if (gesture.kind !== "move") return;
    const move = gesture;
    const stepX = wx - move.lastX;
    const stepY = wy - move.lastY;
    if (stepX === 0 && stepY === 0) return;
    move.rawDx += stepX;
    move.rawDy += stepY;
    move.lastX = wx;
    move.lastY = wy;
    let nextDx = move.rawDx;
    let nextDy = move.rawDy;
    if (move.origin) {
      const snapped = snapMoveFromOrigin(
        move.origin,
        move.rawDx,
        move.rawDy,
        scene.camera.scale,
        altHeld,
      );
      nextDx = snapped.x;
      nextDy = snapped.y;
    }
    const frame = selectionFrame(scene.camera.scale);
    if (frame && !altHeld) {
      const proposed = {
        x: frame.cx - frame.w / 2 + (nextDx - move.dx),
        y: frame.cy - frame.h / 2 + (nextDy - move.dy),
        w: frame.w,
        h: frame.h,
      };
      const peers = scene.shapes
        .filter((shape) => !scene.selectedIds.includes(shape.id) && shape.kind !== "arrow")
        .map((shape) => ({
          x: shape.bbox[0],
          y: shape.bbox[1],
          w: shape.bbox[2] - shape.bbox[0],
          h: shape.bbox[3] - shape.bbox[1],
        }));
      const guided = snapBoxToPeers(proposed, peers, scene.camera.scale);
      nextDx += guided.dx;
      nextDy += guided.dy;
      setGuides(guided.guides);
    } else {
      clearGuides();
    }
    const applyX = nextDx - move.dx;
    const applyY = nextDy - move.dy;
    if (applyX === 0 && applyY === 0) return;
    translateSelection(applyX, applyY);
    move.dx = nextDx;
    move.dy = nextDy;
    markPaperDirty();
  };

  const commitMove = (): void => {
    if (gesture.kind !== "move") return;
    if (gesture.duplicatedIds) {
      pushOp({ type: "addMany", items: snapshotByIds(gesture.duplicatedIds) });
    } else if (Math.hypot(gesture.dx, gesture.dy) > 0.5) {
      const { dx, dy, parts } = gesture;
      pushOp({
        type: "move",
        parts: parts.map((part) => ({ ...part, dx, dy })),
      });
    }
    adoptIntoFrames();
    clearGuides();
    markPaperDirty();
    gesture = { kind: "idle" };
  };

  const startBend = (wx: number, wy: number, pointerId: number): void => {
    gesture = { kind: "bend", pointerId, before: snapshotSelection() };
    applyArrowBend(wx, wy);
    el.style.cursor = "grabbing";
    markPaperDirty();
  };

  const updateBend = (wx: number, wy: number): void => {
    if (gesture.kind !== "bend") return;
    restoreSnapshot(gesture.before);
    applyArrowBend(wx, wy);
    markPaperDirty();
  };

  const commitBend = (): void => {
    if (gesture.kind !== "bend") return;
    const after = snapshotSelection();
    if (JSON.stringify(after) !== JSON.stringify(gesture.before)) {
      pushOp({ type: "mutate", before: gesture.before, after });
    }
    gesture = { kind: "idle" };
  };

  const cancelBend = (): void => {
    if (gesture.kind !== "bend") return;
    restoreSnapshot(gesture.before);
    gesture = { kind: "idle" };
    markPaperDirty();
  };

  const startEndpoint = (which: "from" | "to", wx: number, wy: number, pointerId: number): void => {
    gesture = { kind: "endpoint", pointerId, which, before: snapshotSelection() };
    applyEndpoint(which, wx, wy);
    el.style.cursor = "grabbing";
    markPaperDirty();
  };

  const updateEndpoint = (wx: number, wy: number): void => {
    if (gesture.kind !== "endpoint") return;
    restoreSnapshot(gesture.before);
    applyEndpoint(gesture.which, wx, wy);
    markPaperDirty();
  };

  const commitEndpoint = (): void => {
    if (gesture.kind !== "endpoint") return;
    const after = snapshotSelection();
    if (JSON.stringify(after) !== JSON.stringify(gesture.before)) {
      pushOp({ type: "mutate", before: gesture.before, after });
    }
    gesture = { kind: "idle" };
  };

  const startResize = (
    handle: Exclude<Handle, "rotate" | "delete" | "edit" | "bend" | "from" | "to">,
    wx: number,
    wy: number,
    pointerId: number,
  ): void => {
    const frame = selectionFrame(scene.camera.scale);
    const startBox = selectionScaleBox();
    if (!frame || !startBox) return;
    const local = frameToLocal(wx, wy, frame);
    const anchor = handleAnchor(startBox, handle);
    const cornerX = anchor.x;
    const cornerY = anchor.y;
    gesture = {
      kind: "resize",
      pointerId,
      handle,
      startBox,
      cx: frame.cx,
      cy: frame.cy,
      angle: frame.angle,
      offsetX: local.x - cornerX,
      offsetY: local.y - cornerY,
      before: snapshotSelection(),
    };
  };

  const updateResize = (wx: number, wy: number): void => {
    if (gesture.kind !== "resize") return;
    restoreSnapshot(gesture.before);
    const local = frameToLocal(wx, wy, {
      cx: gesture.cx,
      cy: gesture.cy,
      w: gesture.startBox.w,
      h: gesture.startBox.h,
      angle: gesture.angle,
    });
    const lockAspect =
      shiftHeld ||
      (scene.selectedIds.length === 1 && selectedShapes()[0]?.kind === "image");
    const next = boxFromHandle(
      gesture.startBox,
      gesture.handle,
      local.x - gesture.offsetX,
      local.y - gesture.offsetY,
      lockAspect,
    );
    if (!altHeld) {
      next.w = Math.max(8, Math.round(next.w / 8) * 8);
      next.h = Math.max(8, Math.round(next.h / 8) * 8);
    }
    scaleSelection(gesture.startBox, next);
    markPaperDirty();
  };

  const commitResize = (): void => {
    if (gesture.kind !== "resize") return;
    const after = snapshotSelection();
    if (JSON.stringify(after) !== JSON.stringify(gesture.before)) {
      pushOp({ type: "mutate", before: gesture.before, after });
    }
    gesture = { kind: "idle" };
  };

  const startRotate = (wx: number, wy: number, pointerId: number): void => {
    const frame = selectionFrame(scene.camera.scale);
    if (!frame) return;
    const pointerAngle = Math.atan2(wy - frame.cy, wx - frame.cx);
    gesture = {
      kind: "rotate",
      pointerId,
      cx: frame.cx,
      cy: frame.cy,
      startW: frame.w,
      startH: frame.h,
      startPointerAngle: pointerAngle,
      startFrameAngle: frame.angle,
      pointerAngle,
      lastWx: wx,
      lastWy: wy,
      before: snapshotSelection(),
    };
    el.style.cursor = "grabbing";
    updateRotate(wx, wy);
  };

  const updateRotate = (wx: number, wy: number): void => {
    if (gesture.kind !== "rotate") return;
    restoreSnapshot(gesture.before);
    const raw = Math.atan2(wy - gesture.cy, wx - gesture.cx);
    gesture.pointerAngle = unwrapAngle(gesture.pointerAngle, raw);
    gesture.lastWx = wx;
    gesture.lastWy = wy;
    let next = gesture.startFrameAngle + (gesture.pointerAngle - gesture.startPointerAngle);
    if (shiftHeld) next = snapAngle(next);
    rotateSelection(gesture.cx, gesture.cy, next - gesture.startFrameAngle);
    scene.rotateFrame = {
      cx: gesture.cx,
      cy: gesture.cy,
      w: gesture.startW,
      h: gesture.startH,
      angle: next,
    };
    const handle = rotateHandlePos(scene.rotateFrame, scene.camera.scale);
    const degrees = ((Math.round((normalizeAngle(next) * 180) / Math.PI) % 360) + 360) % 360;
    scene.rotateHint = { degrees, x: handle.x, y: handle.y };
    markPaperDirty();
  };

  const commitRotate = (): void => {
    if (gesture.kind !== "rotate") return;
    const after = snapshotSelection();
    scene.rotateHint = null;
    scene.rotateFrame = null;
    if (JSON.stringify(after) !== JSON.stringify(gesture.before)) {
      pushOp({ type: "mutate", before: gesture.before, after });
    }
    gesture = { kind: "idle" };
    markPaperDirty();
  };

  const cancelRotate = (): void => {
    if (gesture.kind !== "rotate") return;
    restoreSnapshot(gesture.before);
    scene.rotateHint = null;
    scene.rotateFrame = null;
    gesture = { kind: "idle" };
    markPaperDirty();
  };

  const startMarquee = (wx: number, wy: number, pointerId: number, additive: boolean): void => {
    if (!additive) clearSelection();
    scene.marquee = { x: wx, y: wy, w: 0, h: 0 };
    gesture = { kind: "marquee", pointerId, x0: wx, y0: wy, additive };
    markWetDirty();
  };

  const updateMarquee = (wx: number, wy: number): void => {
    if (gesture.kind !== "marquee") return;
    scene.marquee = {
      x: Math.min(gesture.x0, wx),
      y: Math.min(gesture.y0, wy),
      w: Math.abs(wx - gesture.x0),
      h: Math.abs(wy - gesture.y0),
    };
    markWetDirty();
  };

  const commitMarquee = (): void => {
    if (gesture.kind !== "marquee") return;
    const box = scene.marquee;
    scene.marquee = null;
    markWetDirty();
    if (box && (box.w >= MARQUEE_MIN || box.h >= MARQUEE_MIN)) {
      selectInRect(box, gesture.additive);
    }
    gesture = { kind: "idle" };
  };

  const startLasso = (
    wx: number,
    wy: number,
    sx: number,
    sy: number,
    pointerId: number,
    additive: boolean,
  ): void => {
    if (!additive) clearSelection();
    scene.lasso = [{ x: wx, y: wy }];
    gesture = { kind: "lasso", pointerId, additive, lastSx: sx, lastSy: sy };
    markWetDirty();
  };

  const appendLassoSample = (sx: number, sy: number): void => {
    if (gesture.kind !== "lasso") return;
    if (Math.hypot(sx - gesture.lastSx, sy - gesture.lastSy) < minSamplePx()) return;
    const world = toWorld(sx, sy);
    scene.lasso ??= [];
    scene.lasso.push({ x: world.x, y: world.y });
    gesture.lastSx = sx;
    gesture.lastSy = sy;
    markWetDirty();
  };

  const commitLasso = (): void => {
    if (gesture.kind !== "lasso") return;
    const points = scene.lasso;
    scene.lasso = null;
    markWetDirty();
    if (points && polylineLength(points, true) >= MARQUEE_MIN) {
      selectInLasso(points, gesture.additive);
    }
    gesture = { kind: "idle" };
  };

  const clearLasso = (): void => {
    if (scene.lasso) {
      scene.lasso = null;
      markWetDirty();
    }
  };

  const abortOneFinger = (): void => {
    if (gesture.kind === "draw") {
      discardDraw();
      return;
    }
    if (gesture.kind === "create") {
      scene.draftShape = null;
      resetArrowAim();
      gesture = { kind: "idle" };
      return;
    }
    if (gesture.kind === "marquee") {
      scene.marquee = null;
      markWetDirty();
      gesture = { kind: "idle" };
      return;
    }
    if (gesture.kind === "lasso") {
      clearLasso();
      gesture = { kind: "idle" };
      return;
    }
    if (gesture.kind === "move") {
      commitMove();
      return;
    }
    if (gesture.kind === "resize") {
      commitResize();
      return;
    }
    if (gesture.kind === "bend") {
      commitBend();
      return;
    }
    if (gesture.kind === "endpoint") {
      commitEndpoint();
      return;
    }
    if (gesture.kind === "rotate") {
      commitRotate();
      return;
    }
    if (gesture.kind === "erase") {
      finishErase();
      return;
    }
    if (gesture.kind === "pan") gesture = { kind: "idle" };
    scene.draftShape = null;
    resetArrowAim();
    scene.marquee = null;
    clearLasso();
    markWetDirty();
  };

  const cancelOverlay = (): void => {
    if (gesture.kind === "draw") discardDraw();
    scene.draftShape = null;
    resetArrowAim();
    scene.marquee = null;
    clearLasso();
    markWetDirty();
  };

  const syncSelectCursor = (wx: number, wy: number): void => {
    if (isPortDragging()) {
      el.style.cursor = "crosshair";
      return;
    }
    if (useUI.getState().tool !== "select") {
      el.style.cursor = "";
      return;
    }
    const handle = handleAt(wx, wy, scene.camera.scale);
    if (handle === "delete" || handle === "edit") {
      el.style.cursor = "pointer";
      return;
    }
    if (handle === "rotate" || handle === "bend" || handle === "from" || handle === "to") {
      el.style.cursor = "grab";
      return;
    }
    if (handle) {
      const frame = selectionFrame(scene.camera.scale);
      el.style.cursor = resizeCursor(handle, frame?.angle ?? 0);
      return;
    }
    el.style.cursor =
      hitSelectable(wx, wy) || hitsSelection(wx, wy, scene.camera.scale)
        ? "move"
        : useUI.getState().selectMode === "lasso"
          ? "crosshair"
          : "default";
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (event.target instanceof HTMLTextAreaElement) return;
    if (fromOverlay(event)) return;
    if (event.target instanceof Element && event.target.closest("[data-ic-radial]")) return;
    if (event.target instanceof Element && event.target.closest("[data-selection-bar]")) return;
    if (isTextEditing()) commitTextEdit();
    noteInteraction();
    setHoverShape(null);

    event.preventDefault();
    useUI.getState().setContextMenu(null);
    scheduleLongPress(localPoint(el, event).x, localPoint(el, event).y);

    if (event.pointerType === "pen") penDown = true;

    if (gesture.kind === "draw" && event.pointerType === "pen") {
      const already = localPoint(el, event);
      pointers.set(event.pointerId, {
        x: already.x,
        y: already.y,
        type: event.pointerType,
      });
      el.setPointerCapture(event.pointerId);
      gesture.pointerId = event.pointerId;
      return;
    }

    const screen = localPoint(el, event);
    const palm = isPalmRejected(event);

    if (event.pointerType === "touch") {
      pointers.set(event.pointerId, {
        x: screen.x,
        y: screen.y,
        type: event.pointerType,
      });
      el.setPointerCapture(event.pointerId);
      if (touchCount() >= 2) {
        abortOneFinger();
        beginMultiTouch(event.pointerId, screen.x, screen.y);
        return;
      }
      if (palm) return;
    } else {
      if (palm) return;
      pointers.set(event.pointerId, {
        x: screen.x,
        y: screen.y,
        type: event.pointerType,
      });
      el.setPointerCapture(event.pointerId);
    }

    const ui = useUI.getState();
    const wantsPan = spaceHeld || event.button === 1 || ui.tool === "hand";

    if (wantsPan) {
      cancelOverlay();
      gesture = { kind: "pan", pointerId: event.pointerId, lastX: screen.x, lastY: screen.y };
      el.style.cursor = "grabbing";
      return;
    }

    if (event.button !== 0 && event.pointerType === "mouse") return;

    if (ui.tool === "eraser" || hardwareErase(event)) {
      const removed: { index: number; item: SceneItem }[] = [];
      eraseAt(screen.x, screen.y, removed);
      gesture = {
        kind: "erase",
        pointerId: event.pointerId,
        lastSx: screen.x,
        lastSy: screen.y,
        removed,
        splitIds: new Set(),
      };
      el.style.cursor = "cell";
      return;
    }

    const world = toWorld(screen.x, screen.y);
    if (ui.connectFromId) {
      const hit = hitSelectable(world.x, world.y);
      const shape = hit?.bucket === "shapes" ? getShapeById(hit.id) : undefined;
      if (shape && isBindableShape(shape) && shape.id !== ui.connectFromId) {
        linkShapes(ui.connectFromId, shape.id, null, null);
      }
      ui.setConnectFrom(null);
      gesture = { kind: "idle" };
      return;
    }
    const additive = event.shiftKey || shiftHeld;
    const duplicate = event.altKey || altHeld;
    const wantsText =
      ui.tool === "select" || (isShapeTool(ui.tool) && ui.tool !== "arrow");

    if (
      wantsText &&
      performance.now() > ignoreTextUntil &&
      (event.detail >= 2 || isDoubleTap(screen.x, screen.y))
    ) {
      // Stepping into a group outranks text editing: the second click should reach the
      // child under the pointer, and only a further double-click then edits its text.
      const inner = ui.tool === "select" ? hitSelectable(world.x, world.y) : null;
      if (inner && enterGroupAt(inner.id)) {
        setSelection(expandToGroups([inner.id]));
        gesture = { kind: "idle" };
        return;
      }
      if (beginTextEditAt(el, world.x, world.y)) {
        finishPlacement();
        gesture = { kind: "idle" };
        return;
      }
      if (ui.tool === "select") {
        insertFreeText(el, world.x, world.y);
        finishPlacement();
        gesture = { kind: "idle" };
        return;
      }
    }

    if (ui.tool === "laser") {
      beginLaserTrail(world.x, world.y);
      gesture = { kind: "laser", pointerId: event.pointerId, lastSx: screen.x, lastSy: screen.y };
      return;
    }

    if (ui.tool === "text") {
      if (beginTextEditAt(el, world.x, world.y)) {
        finishPlacement();
        gesture = { kind: "idle" };
        return;
      }
      insertFreeText(el, world.x, world.y);
      finishPlacement();
      gesture = { kind: "idle" };
      return;
    }

    if (ui.tool === "arrow") {
      el.style.cursor = "crosshair";
      if (arrowStart) {
        onArrowClick(world.x, world.y);
        gesture = { kind: "idle" };
        return;
      }
      scene.wetStroke = null;
      scene.wetPredicted = [];
      onArrowClick(world.x, world.y);
      gesture = { kind: "arrow", pointerId: event.pointerId, downSx: screen.x, downSy: screen.y };
      return;
    }

    if (ui.tool === "select") {
      if (grabExisting(world.x, world.y, event.pointerId, additive, duplicate)) return;
      if (ui.selectMode === "lasso") {
        startLasso(world.x, world.y, screen.x, screen.y, event.pointerId, additive);
      } else {
        startMarquee(world.x, world.y, event.pointerId, additive);
      }
      return;
    }

    if (isShapeTool(ui.tool)) {
      if (ui.tool === "image" && !ui.pendingImage) return;
      if (grabExisting(world.x, world.y, event.pointerId, additive, duplicate)) return;
      startCreate(ui.tool, world.x, world.y, event.pointerId);
      return;
    }

    startDraw(sampleFromPointer(event, screen.x, screen.y), screen, event.pointerId, "pointer");
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (gesture.kind === "idle" && fromOverlay(event)) return;
    noteInteraction();
    const screen = localPoint(el, event);
    if (longPressOrigin && Math.hypot(screen.x - longPressOrigin.x, screen.y - longPressOrigin.y) > 10) {
      cancelLongPress();
    }
    if (pointers.has(event.pointerId)) {
      pointers.set(event.pointerId, {
        x: screen.x,
        y: screen.y,
        type: event.pointerType,
      });
    }

    if (event.pointerType === "touch") {
      markChordMove(event.pointerId, screen.x, screen.y);
      if (chord && touchCount() >= 2) {
        if (!chord.moved) return;
        if (gesture.kind !== "pinch") beginPinch();
      }
    }

    if (isPalmRejected(event) && touchCount() < 2) return;

    if (gesture.kind === "pinch") {
      const pts = firstTwo(pointers);
      if (!pts) return;
      const [a, b] = pts;
      const cx = (a.x + b.x) / 2;
      const cy = (a.y + b.y) / 2;
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const { pinch } = gesture;
      scene.camera.scale = clampZoom(pinch.startScale * (dist / pinch.startDist));
      scene.camera.x = cx - pinch.startWorldX * scene.camera.scale;
      scene.camera.y = cy - pinch.startWorldY * scene.camera.scale;
      markCameraChanged();
      markPaperDirty();
      if (scene.wetStroke) markWetDirty();
      return;
    }

    if (gesture.kind === "pan" && gesture.pointerId === event.pointerId) {
      panBy(screen.x - gesture.lastX, screen.y - gesture.lastY);
      gesture.lastX = screen.x;
      gesture.lastY = screen.y;
      markPaperDirty();
      if (scene.wetStroke) markWetDirty();
      return;
    }

    if (
      gesture.kind === "draw" &&
      (gesture.pointerId === event.pointerId || event.pointerType === "pen")
    ) {
      if (event.pointerType === "pen") gesture.pointerId = event.pointerId;
      appendPointerSamples(event, "pointer");
      setPredictedTip(event);
      return;
    }

    if (gesture.kind === "laser" && gesture.pointerId === event.pointerId) {
      for (const sample of coalescedSamples(event)) {
        const p = localPoint(el, sample);
        if (Math.hypot(p.x - gesture.lastSx, p.y - gesture.lastSy) < minSamplePx()) continue;
        const world = toWorld(p.x, p.y);
        appendLaserTrail(world.x, world.y);
        gesture.lastSx = p.x;
        gesture.lastSy = p.y;
      }
      return;
    }

    if (gesture.kind === "arrow" && gesture.pointerId === event.pointerId) {
      const samples = coalescedSamples(event);
      const last = samples[samples.length - 1] ?? event;
      const p = localPoint(el, last);
      const world = toWorld(p.x, p.y);
      previewArrowEnd(world.x, world.y);
      return;
    }

    if (gesture.kind === "create" && gesture.pointerId === event.pointerId) {
      const world = toWorld(screen.x, screen.y);
      updateCreate(world.x, world.y);
      return;
    }

    if (gesture.kind === "move" && gesture.pointerId === event.pointerId) {
      const world = toWorld(screen.x, screen.y);
      updateMove(world.x, world.y);
      return;
    }

    if (gesture.kind === "resize" && gesture.pointerId === event.pointerId) {
      const world = toWorld(screen.x, screen.y);
      updateResize(world.x, world.y);
      return;
    }

    if (gesture.kind === "bend" && gesture.pointerId === event.pointerId) {
      const world = toWorld(screen.x, screen.y);
      updateBend(world.x, world.y);
      return;
    }

    if (gesture.kind === "endpoint" && gesture.pointerId === event.pointerId) {
      const world = toWorld(screen.x, screen.y);
      updateEndpoint(world.x, world.y);
      return;
    }

    if (gesture.kind === "rotate" && gesture.pointerId === event.pointerId) {
      const world = toWorld(screen.x, screen.y);
      updateRotate(world.x, world.y);
      return;
    }

    if (gesture.kind === "marquee" && gesture.pointerId === event.pointerId) {
      const world = toWorld(screen.x, screen.y);
      updateMarquee(world.x, world.y);
      return;
    }

    if (gesture.kind === "lasso" && gesture.pointerId === event.pointerId) {
      for (const sample of coalescedSamples(event)) {
        const p = localPoint(el, sample);
        appendLassoSample(p.x, p.y);
      }
      return;
    }

    if (gesture.kind === "erase" && gesture.pointerId === event.pointerId) {
      for (const sample of coalescedSamples(event)) {
        const p = localPoint(el, sample);
        if (Math.hypot(p.x - gesture.lastSx, p.y - gesture.lastSy) < minSamplePx()) {
          continue;
        }
        gesture.lastSx = p.x;
        gesture.lastSy = p.y;
        eraseAt(p.x, p.y, gesture.removed);
      }
      return;
    }

    if (gesture.kind === "idle" && isPortDragging()) return;

    if (gesture.kind === "idle") {
      const world = toWorld(screen.x, screen.y);
      const coarse =
        typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
      if (!coarse && event.pointerType !== "touch") {
        const hit = hitSelectable(world.x, world.y);
        const shape = hit?.bucket === "shapes" ? getShapeById(hit.id) : undefined;
        setHoverShape(shape && isBindableShape(shape) ? shape.id : null);
      }
      if (useUI.getState().tool === "arrow") {
        el.style.cursor = "crosshair";
        if (arrowStart) previewArrowEnd(world.x, world.y);
      } else {
        if (arrowStart || scene.draftBind) resetArrowAim();
        syncSelectCursor(world.x, world.y);
      }
    }
  };

  const endPointer = (event: PointerEvent): void => {
    if (gesture.kind === "idle" && fromOverlay(event)) return;
    cancelLongPress();
    if (event.pointerType === "pen") {
      if (stylusTouchIds.size === 0) {
        penDown = false;
        palmBlockUntil = performance.now() + PALM_GRACE_MS;
      }
    }

    pointers.delete(event.pointerId);
    if (el.hasPointerCapture(event.pointerId)) {
      el.releasePointerCapture(event.pointerId);
    }

    if (event.pointerType === "touch") finishTouchChord();

    const tapScreen = localPoint(el, event);
    const wasClick =
      (gesture.kind === "move" && Math.hypot(gesture.dx, gesture.dy) < 6) ||
      (gesture.kind === "marquee" &&
        (!scene.marquee || (scene.marquee.w < MARQUEE_MIN && scene.marquee.h < MARQUEE_MIN))) ||
      (gesture.kind === "lasso" && polylineLength(scene.lasso ?? [], true) < MARQUEE_MIN) ||
      gesture.kind === "idle";

    if (gesture.kind === "draw" && gesture.pointerId === event.pointerId) {
      appendPointerSamples(event, "pointer");
      commitDraw();
    } else if (gesture.kind === "arrow" && gesture.pointerId === event.pointerId) {
      const travel = Math.hypot(tapScreen.x - gesture.downSx, tapScreen.y - gesture.downSy);
      gesture = { kind: "idle" };
      if (event.type === "pointercancel") {
        resetArrowAim();
      } else if (travel >= ARROW_DRAG_PX && arrowStart) {
        const world = toWorld(tapScreen.x, tapScreen.y);
        const endHit = resolveBindEnd(scene.shapes, world.x, world.y, arrowStart.bind?.id);
        const endBind = endHit ? { id: endHit.id, point: endHit.point } : null;
        const made = commitArrow(arrowStart, world, endBind);
        resetArrowAim();
        if (made) finishPlacement();
      }
    } else if (gesture.kind === "create" && gesture.pointerId === event.pointerId) {
      const world = toWorld(localPoint(el, event).x, localPoint(el, event).y);
      commitCreate(world.x, world.y);
    } else if (gesture.kind === "move" && gesture.pointerId === event.pointerId) {
      commitMove();
      markSelectionChanged();
    } else if (gesture.kind === "resize" && gesture.pointerId === event.pointerId) {
      commitResize();
      markSelectionChanged();
    } else if (gesture.kind === "bend" && gesture.pointerId === event.pointerId) {
      commitBend();
    } else if (gesture.kind === "endpoint" && gesture.pointerId === event.pointerId) {
      commitEndpoint();
    } else if (gesture.kind === "rotate" && gesture.pointerId === event.pointerId) {
      commitRotate();
    } else if (gesture.kind === "marquee" && gesture.pointerId === event.pointerId) {
      commitMarquee();
    } else if (gesture.kind === "lasso" && gesture.pointerId === event.pointerId) {
      for (const sample of coalescedSamples(event)) {
        const p = localPoint(el, sample);
        appendLassoSample(p.x, p.y);
      }
      commitLasso();
    } else if (gesture.kind === "erase" && gesture.pointerId === event.pointerId) {
      finishErase();
    } else if (gesture.kind === "laser" && gesture.pointerId === event.pointerId) {
      const p = localPoint(el, event);
      const world = toWorld(p.x, p.y);
      appendLaserTrail(world.x, world.y);
      endLaserTrail();
      gesture = { kind: "idle" };
    } else if (gesture.kind === "pan" && gesture.pointerId === event.pointerId) {
      gesture = { kind: "idle" };
    } else if (gesture.kind === "pinch") {
      if (pointers.size < 2) {
        const remaining = pointers.values().next().value;
        if (remaining) {
          const remainingId = pointers.keys().next().value ?? event.pointerId;
          gesture = {
            kind: "pan",
            pointerId: remainingId,
            lastX: remaining.x,
            lastY: remaining.y,
          };
        } else {
          gesture = { kind: "idle" };
        }
      }
    }

    if (wasClick && isDoubleTap(tapScreen.x, tapScreen.y)) {
      const world = toWorld(tapScreen.x, tapScreen.y);
      const hit = hitSelectable(world.x, world.y);
      if (hit?.bucket === "connectors") beginTextEdit(el, { bucket: "connectors", id: hit.id });
    }
    if (wasClick && !suppressTap) noteTap(tapScreen.x, tapScreen.y);
    suppressTap = false;
    if (gesture.kind === "idle") syncCursor(el);
  };

  const onWheel = (event: WheelEvent): void => {
    if (fromOverlay(event)) return;
    if (isTextEditing()) commitTextEdit();
    event.preventDefault();
    noteInteraction();
    const point = localPoint(el, event);
    if (event.ctrlKey || event.metaKey) {
      const factor = Math.exp(-event.deltaY * 0.012);
      zoomAt(point.x, point.y, scene.camera.scale * factor);
    } else {
      panBy(-event.deltaX, -event.deltaY);
    }
    markPaperDirty();
    if (scene.wetStroke) markWetDirty();
  };

  const openContext = (sx: number, sy: number): void => {
    const world = toWorld(sx, sy);
    const hit = hitSelectable(world.x, world.y);
    if (hit && !isSelected(hit.id)) setSelection(expandToGroups([hit.id]));
    useUI.getState().setContextMenu({
      x: sx,
      y: sy,
      kind: hit || scene.selectedIds.length > 0 ? "selection" : "canvas",
    });
  };

  const onContextMenu = (event: MouseEvent): void => {
    if (fromOverlay(event)) return;
    event.preventDefault();
    const p = localPoint(el, event);
    openContext(p.x, p.y);
  };

  const nudge = (dx: number, dy: number): void => {
    if (scene.selectedIds.length === 0) return;
    const step = (shiftHeld ? 10 : 1) / scene.camera.scale;
    const mx = dx * step;
    const my = dy * step;
    const parts = selectedMoveParts(mx, my);
    if (parts.length === 0) return;
    translateSelection(mx, my);
    pushOp({ type: "move", parts });
    markPaperDirty();
  };

  const rotateBy = (angle: number): void => {
    if (scene.selectedIds.length === 0) return;
    const frame = selectionFrame(scene.camera.scale);
    if (!frame) return;
    const before = snapshotSelection();
    rotateSelection(frame.cx, frame.cy, angle);
    const after = snapshotSelection();
    if (JSON.stringify(after) === JSON.stringify(before)) return;
    pushOp({ type: "mutate", before, after });
    markPaperDirty();
  };

  const zoomFromCenter = (nextScale: number): void => {
    const { width, height } = getViewportSize();
    zoomAt(width / 2, height / 2, nextScale);
    markPaperDirty();
    if (scene.wetStroke || scene.draftShape) markWetDirty();
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    const active = typeof document === "undefined" ? null : document.activeElement;
    if (isTypingTarget(event.target) || isTypingTarget(active) || isTextEditing()) {
      if (event.code === "ShiftLeft" || event.code === "ShiftRight") shiftHeld = true;
      if (event.code === "Escape" && event.target instanceof HTMLInputElement) {
        useUI.getState().setSearchOpen(false);
      }
      return;
    }
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") {
      shiftHeld = true;
      if (gesture.kind === "rotate") updateRotate(gesture.lastWx, gesture.lastWy);
    }
    if (event.code === "AltLeft" || event.code === "AltRight") {
      altHeld = true;
    }

    const meta = event.metaKey || event.ctrlKey;

    if (meta && event.code === "KeyS") {
      event.preventDefault();
      void saveDocumentFile();
      return;
    }
    if (meta && event.code === "KeyO") {
      event.preventDefault();
      void openDocumentFile();
      return;
    }
    if (meta && event.code === "KeyK") {
      event.preventDefault();
      const ui = useUI.getState();
      ui.setCommandOpen(!ui.commandOpen);
      return;
    }
    if (meta && event.code === "KeyF") {
      event.preventDefault();
      useUI.getState().setHelpOpen(false);
      useUI.getState().setSearchOpen(true);
      return;
    }
    if (meta && event.code === "Digit1") {
      event.preventDefault();
      zoomToSelection();
      return;
    }
    if (meta && event.shiftKey && event.code === "Digit0") {
      event.preventDefault();
      const view = getViewportSize();
      fitToContent(view.width || 800, view.height || 600, 72);
      return;
    }
    if (meta && event.code === "BracketRight") {
      event.preventDefault();
      bringForward();
      return;
    }
    if (meta && event.code === "BracketLeft") {
      event.preventDefault();
      sendBack();
      return;
    }

    if (event.code === "Escape") {
      const ui = useUI.getState();
      if (ui.contextMenu) {
        event.preventDefault();
        ui.setContextMenu(null);
        return;
      }
      if (ui.commandOpen) {
        event.preventDefault();
        ui.setCommandOpen(false);
        return;
      }
      if (ui.documentsOpen) {
        event.preventDefault();
        ui.setDocumentsOpen(false);
        return;
      }
      if (ui.moreOpen) {
        event.preventDefault();
        ui.setMoreOpen(false);
        return;
      }
      if (ui.radialOpen) {
        event.preventDefault();
        ui.setRadialOpen(false);
        return;
      }
    }

    if (useUI.getState().searchOpen && event.code === "Escape") {
      event.preventDefault();
      useUI.getState().setSearchOpen(false);
      return;
    }

    if (meta && event.code === "KeyP") {
      event.preventDefault();
      const ui = useUI.getState();
      if (!ui.exportOpen) {
        ui.setHelpOpen(false);
        ui.setExportOpen(true);
      }
      return;
    }

    if (useUI.getState().exportOpen) {
      if (event.code === "Escape") {
        event.preventDefault();
        useUI.getState().setExportOpen(false);
      }
      return;
    }

    if (useUI.getState().settingsOpen) {
      if (event.code === "Escape") {
        event.preventDefault();
        useUI.getState().setSettingsOpen(false);
      }
      return;
    }

    if (useUI.getState().helpOpen) {
      if (event.code === "Escape" || event.key === "?" || (event.shiftKey && event.code === "Slash" && !meta)) {
        event.preventDefault();
        useUI.getState().setHelpOpen(false);
      }
      return;
    }

    if (!meta && (event.key === "?" || (event.shiftKey && event.code === "Slash"))) {
      event.preventDefault();
      useUI.getState().setHelpOpen(true);
      return;
    }

    if (event.code === "Space") {
      spaceHeld = true;
      if (gesture.kind === "idle") el.style.cursor = "grab";
      event.preventDefault();
    }

    if (meta && event.code === "KeyZ") {
      event.preventDefault();
      if (event.shiftKey) applyRedo();
      else applyUndo();
      return;
    }
    if (meta && event.code === "KeyY") {
      event.preventDefault();
      applyRedo();
      return;
    }
    if (meta && (event.code === "Equal" || event.code === "NumpadAdd")) {
      event.preventDefault();
      zoomFromCenter(scene.camera.scale * 1.15);
      return;
    }
    if (meta && (event.code === "Minus" || event.code === "NumpadSubtract")) {
      event.preventDefault();
      zoomFromCenter(scene.camera.scale / 1.15);
      return;
    }
    if (meta && event.code === "Digit0") {
      event.preventDefault();
      zoomFromCenter(1);
      return;
    }

    if (meta && event.code === "KeyA") {
      event.preventDefault();
      if (gesture.kind === "idle") selectAll();
      return;
    }
    if (meta && event.code === "KeyC") {
      event.preventDefault();
      if (gesture.kind === "idle") copySelection();
      return;
    }
    if (meta && event.code === "KeyX") {
      event.preventDefault();
      if (gesture.kind === "idle") cutSelection();
      return;
    }
    if (meta && event.code === "KeyV") {
      event.preventDefault();
      if (gesture.kind === "idle") pasteClipboard();
      return;
    }
    if (meta && event.code === "KeyD") {
      event.preventDefault();
      if (gesture.kind === "idle") duplicateSelection();
      return;
    }
    if (meta && event.code === "KeyG") {
      event.preventDefault();
      if (gesture.kind !== "idle") return;
      if (event.shiftKey) ungroupSelection();
      else groupSelection();
      return;
    }

    if (event.code === "Escape") {
      event.preventDefault();
      if (currentQuickAdd()) {
        clearQuickAdd();
        return;
      }
      const locked = useUI.getState();
      if (locked.connectFromId) {
        locked.setConnectFrom(null);
        return;
      }
      if (locked.toolLocked) {
        useUI.setState({ toolLocked: false });
        return;
      }
      if (arrowStart || scene.draftBind) {
        resetArrowAim();
        return;
      }
      if (gesture.kind === "draw") {
        discardDraw();
        return;
      }
      if (gesture.kind === "laser") {
        endLaserTrail();
        gesture = { kind: "idle" };
        return;
      }
      if (gesture.kind === "create") {
        scene.draftShape = null;
        clearArrowBind();
        markWetDirty();
        gesture = { kind: "idle" };
        return;
      }
      if (gesture.kind === "marquee") {
        scene.marquee = null;
        markWetDirty();
        gesture = { kind: "idle" };
        return;
      }
      if (gesture.kind === "lasso") {
        clearLasso();
        gesture = { kind: "idle" };
        return;
      }
      if (gesture.kind === "rotate") {
        cancelRotate();
        return;
      }
      if (gesture.kind === "bend") {
        cancelBend();
        return;
      }
      const ui = useUI.getState();
      if (ui.toolFlyout) {
        ui.setToolFlyout(null);
        return;
      }
      clearLaserTrails();
      clearSelection();
      return;
    }

    if (event.code === "Enter" && !meta && gesture.kind === "idle") {
      const shapes = selectedShapes().filter(isBindableShape);
      if (shapes.length === 2) {
        event.preventDefault();
        const from = shapes[0];
        const to = shapes[1];
        if (from && to) linkShapes(from.id, to.id, null, null);
        return;
      }
    }

    if (event.repeat && (event.code === "ArrowLeft" || event.code === "ArrowRight" || event.code === "ArrowUp" || event.code === "ArrowDown")) {
      event.preventDefault();
      if (gesture.kind !== "idle") return;
      if (event.code === "ArrowLeft") nudge(-1, 0);
      if (event.code === "ArrowRight") nudge(1, 0);
      if (event.code === "ArrowUp") nudge(0, -1);
      if (event.code === "ArrowDown") nudge(0, 1);
      return;
    }

    if (event.repeat || meta || event.altKey) return;

    const ui = useUI.getState();
    if (ui.toolFlyout && (/^Digit[0-9]$/.test(event.code) || /^Numpad[0-9]$/.test(event.code))) {
      event.preventDefault();
      const index = flyoutDigitIndex(event.code);
      if (index === null) return;
      if (ui.toolFlyout === "select") {
        const mode = SELECT_MODES[index];
        if (mode) {
          ui.setSelectMode(mode);
          ui.setTool("select");
          ui.setToolFlyout(null);
        }
        return;
      }
      if (ui.toolFlyout === "shapes") {
        const shape = SHAPE_GROUP[index];
        if (shape) {
          ui.setTool(shape);
          ui.setToolFlyout(null);
        }
        return;
      }
      return;
    }

    if (event.code === "KeyS") {
      event.preventDefault();
      if (!isShapeGroupTool(ui.tool)) ui.setTool(ui.lastShapeTool);
      ui.setToolFlyout(ui.toolFlyout === "shapes" ? null : "shapes");
      return;
    }

    if (event.code === "KeyL") {
      event.preventDefault();
      ui.setSelectMode("lasso");
      ui.setTool("select");
      ui.setToolFlyout(null);
      return;
    }

    const nextTool = toolFromCode(event.code);
    if (nextTool) {
      event.preventDefault();
      if (nextTool === "select") {
        if (ui.tool === "select") {
          ui.setToolFlyout(ui.toolFlyout === "select" ? null : "select");
        } else {
          ui.setTool("select");
        }
        return;
      }
      if (nextTool === "image") ui.requestPickImage();
      else ui.setTool(nextTool);
      if (nextTool !== "arrow") resetArrowAim();
      return;
    }

    if (event.code === "Backspace" || event.code === "Delete") {
      event.preventDefault();
      if (gesture.kind === "idle") deleteSelection();
    }
    if (event.code === "ArrowLeft") {
      event.preventDefault();
      if (gesture.kind === "idle") nudge(-1, 0);
    }
    if (event.code === "ArrowRight") {
      event.preventDefault();
      if (gesture.kind === "idle") nudge(1, 0);
    }
    if (event.code === "ArrowUp") {
      event.preventDefault();
      if (gesture.kind === "idle") nudge(0, -1);
    }
    if (event.code === "ArrowDown") {
      event.preventDefault();
      if (gesture.kind === "idle") nudge(0, 1);
    }
    if (event.code === "BracketLeft") {
      event.preventDefault();
      if (gesture.kind === "idle") rotateBy(-Math.PI / 12);
    }
    if (event.code === "BracketRight") {
      event.preventDefault();
      if (gesture.kind === "idle") rotateBy(Math.PI / 12);
    }
  };

  const onKeyUp = (event: KeyboardEvent): void => {
    if (event.code === "Space") {
      spaceHeld = false;
      if (gesture.kind === "idle") syncCursor(el);
    }
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") {
      shiftHeld = false;
      if (gesture.kind === "rotate") updateRotate(gesture.lastWx, gesture.lastWy);
    }
    if (event.code === "AltLeft" || event.code === "AltRight") {
      altHeld = false;
    }
  };

  const onRawUpdate = (event: Event): void => {
    const ev = event as PointerEvent;
    if (gesture.kind !== "draw" || gesture.pointerId !== ev.pointerId) return;
    if (isPalmRejected(ev)) return;
    appendPointerSamples(ev, "raw");
    setPredictedTip(ev);
  };

  const asStylusTouch = (touch: Touch): StylusTouchLike => {
    const apple = touch as Touch & {
      touchType?: string;
      altitudeAngle?: number;
      azimuthAngle?: number;
    };
    return {
      identifier: apple.identifier,
      clientX: apple.clientX,
      clientY: apple.clientY,
      force: apple.force,
      altitudeAngle: apple.altitudeAngle,
      azimuthAngle: apple.azimuthAngle,
      touchType: apple.touchType,
    };
  };

  const feedStylusTouch = (touch: StylusTouchLike, timeStamp: number, phase: "start" | "move" | "end"): void => {
    const screen = localPoint(el, touch);
    const point = sampleFromTouch(touch, screen.x, screen.y, timeStamp);
    if (phase === "start") {
      stylusTouchIds.add(touch.identifier);
      penDown = true;
      if (gesture.kind === "idle" && useUI.getState().tool === "pen") {
        startDraw(point, screen, -(touch.identifier + 1), "touch");
        return;
      }
    }
    if (phase === "end") stylusTouchIds.delete(touch.identifier);
    if (gesture.kind === "draw") appendDrawSample(point, screen.x, screen.y, "touch");
  };

  const onTouchStart = (event: TouchEvent): void => {
    if (fromOverlay(event)) return;
    const apple = isAppleTouchDevice();
    let consumed = false;
    for (const touch of Array.from(event.changedTouches)) {
      const stylus = asStylusTouch(touch);
      if (!shouldFeedTouchSample(stylus, { appleDevice: apple, penDrawing: gesture.kind === "draw" })) {
        continue;
      }
      consumed = true;
      feedStylusTouch(stylus, event.timeStamp, "start");
    }
    if (consumed) event.preventDefault();
  };

  const onTouchMove = (event: TouchEvent): void => {
    if (gesture.kind !== "draw" && fromOverlay(event)) return;
    const apple = isAppleTouchDevice();
    let consumed = false;
    for (const touch of Array.from(event.changedTouches)) {
      const stylus = asStylusTouch(touch);
      if (!shouldFeedTouchSample(stylus, { appleDevice: apple, penDrawing: gesture.kind === "draw" })) {
        continue;
      }
      consumed = true;
      feedStylusTouch(stylus, event.timeStamp, "move");
    }
    if (consumed) event.preventDefault();
  };

  const onTouchEnd = (event: TouchEvent): void => {
    if (gesture.kind !== "draw" && fromOverlay(event)) return;
    const apple = isAppleTouchDevice();
    let consumed = false;
    for (const touch of Array.from(event.changedTouches)) {
      const stylus = asStylusTouch(touch);
      if (
        !stylusTouchIds.has(touch.identifier) &&
        !shouldFeedTouchSample(stylus, { appleDevice: apple, penDrawing: gesture.kind === "draw" })
      ) {
        continue;
      }
      consumed = true;
      feedStylusTouch(stylus, event.timeStamp, "end");
    }
    if (consumed) event.preventDefault();
    if (stylusTouchIds.size === 0) {
      if (gesture.kind === "draw") commitDraw();
      const penPointer = [...pointers.values()].some((p) => p.type === "pen");
      if (!penPointer) {
        penDown = false;
        palmBlockUntil = performance.now() + PALM_GRACE_MS;
      }
    }
  };

  const placeImageFile = async (file: File, wx: number, wy: number): Promise<void> => {
    const pending = await readImageFile(file);
    if (!pending) return;
    const { w, h } = imageSize(pending);
    const shape = createImageShape(wx - w / 2, wy - h / 2, w, h, pending);
    commitImage(shape, pending.blob);
    adoptIntoFrames();
    useUI.getState().setPendingImage(null);
    finishPlacement();
  };

  const onDragOver = (event: DragEvent): void => {
    const types = [...(event.dataTransfer?.types ?? [])];
    if (!types.includes("Files")) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  };

  const onDrop = (event: DragEvent): void => {
    event.preventDefault();
    const file = [...(event.dataTransfer?.files ?? [])].find((item) => item.type.startsWith("image/"));
    if (!file) return;
    const screen = localPoint(el, event);
    const world = toWorld(screen.x, screen.y);
    void placeImageFile(file, world.x, world.y);
  };

  const onPaste = (event: ClipboardEvent): void => {
    if (isTextEditing()) return;
    const data = event.clipboardData;
    if (!data) return;
    const json =
      data.getData("application/x-drawlapse+json") ||
      (() => {
        const text = data.getData("text/plain");
        if (text.includes("\"items\"") && text.includes("\"bucket\"")) return text;
        return "";
      })();
    if (json && pasteFromPayload(json)) {
      event.preventDefault();
      return;
    }
    const item = [...(data.items ?? [])].find((entry) => entry.type.startsWith("image/"));
    if (item) {
      const file = item.getAsFile();
      if (!file) return;
      event.preventDefault();
      const view = getViewportSize();
      const world = toWorld(view.width / 2, view.height / 2);
      void placeImageFile(file, world.x, world.y);
      return;
    }
    const text = data.getData("text/plain");
    if (text && pasteTextAsShape(text)) event.preventDefault();
  };

  el.addEventListener("pointerdown", onPointerDown);
  el.addEventListener("pointermove", onPointerMove);
  el.addEventListener("pointerrawupdate", onRawUpdate);
  el.addEventListener("pointerup", endPointer);
  el.addEventListener("pointercancel", endPointer);
  el.addEventListener("touchstart", onTouchStart, { passive: false });
  el.addEventListener("touchmove", onTouchMove, { passive: false });
  el.addEventListener("touchend", onTouchEnd, { passive: false });
  el.addEventListener("touchcancel", onTouchEnd, { passive: false });
  el.addEventListener("wheel", onWheel, { passive: false });
  el.addEventListener("contextmenu", onContextMenu);
  el.addEventListener("dragover", onDragOver);
  el.addEventListener("drop", onDrop);
  if (windowKeys) {
    window.addEventListener("paste", onPaste);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
  }

  return () => {
    el.removeEventListener("pointerdown", onPointerDown);
    el.removeEventListener("pointermove", onPointerMove);
    el.removeEventListener("pointerrawupdate", onRawUpdate);
    el.removeEventListener("pointerup", endPointer);
    el.removeEventListener("pointercancel", endPointer);
    el.removeEventListener("touchstart", onTouchStart);
    el.removeEventListener("touchmove", onTouchMove);
    el.removeEventListener("touchend", onTouchEnd);
    el.removeEventListener("touchcancel", onTouchEnd);
    endLaserTrail();
    el.removeEventListener("wheel", onWheel);
    el.removeEventListener("contextmenu", onContextMenu);
    el.removeEventListener("dragover", onDragOver);
    el.removeEventListener("drop", onDrop);
    if (windowKeys) {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    }
    disposeTextEdit();
    el.style.cursor = "";
  };
}

function syncCursor(el: HTMLElement): void {
  el.style.cursor = useUI.getState().tool === "arrow" ? "crosshair" : "";
}
