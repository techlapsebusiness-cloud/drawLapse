import { clampZoom, panBy, screenPt, toWorld, zoomAt, type ScreenPt, type Viewport, type WorldPt } from "./coords";
import { getScene, setInteracting, setViewport, subscribeDoc } from "./doc";
import { ERASER_PX, hitsAlong } from "./eraser";
import { pickSelectable, pickTarget } from "./hit";
import { BASIC_SHAPES, placeOrigin, type Placeable } from "./catalog";
import { commit } from "./history";
import { DROP_PX } from "./ink";
import { discardsTouchGesture, singleTouch, type PalmView } from "./palm";
import { chipPalette } from "./chip";
import { applyView, clearCanvas, drawConnectOutline, drawGuides, drawItem, drawMarquee, drawPorts, drawRoute, nodesById, paintPaper, paintRegion, paintWet, strokeBox, type Pen } from "./render";
import { liveHasWork, liveSession, liveTime, paintLive, paperMotion, prefersReducedMotion, stopLive, subscribeLive, type LiveView } from "./live";
import { replayDuration } from "./motion";
import { cancelConnect, connectPhase, subscribeConnect, takeConnectTap } from "./connectMode";
import { deleteSelection, nudgeSelection } from "./diagramAct";
import { diagramSelection, setDiagramChrome, setDiagramSelection, subscribeDiagram } from "./diagramSel";
import { commitEditor, editorSession, openEditor, openLabelEditor, revertEditor } from "./editor";
import { placeChip, subscribePlaced } from "./place";
import { getQuickAdd, setQuickAdd } from "./quickAdd";
import { PORT_HIT, portPoint, routeNodes, topmostPort, type Side } from "./route";
import { movedPast, nodesTouching, rectBetween, selectionAfterClick, selectionAfterMarquee, snapMove, type Guide, type Rect } from "./select";
import { isDoubleTap, recordTap, type LastTap } from "./tap";
import { NODE_H, NODE_W, strokePt, type Edge, type Item, type Node, type Stroke, type StrokePt, type StrokeStyle } from "./scene";
import { readAltitude } from "./tilt";
import { closePicker, guardPointerDown, isPickerOpen } from "../ui/floatGuard";

export type CanvasTool = "select" | "pan" | "pencil" | "eraser";

const WHEEL_ZOOM = 0.0025;
const BUTTON_ZOOM = 1.25;
/** Quiet time after a zoom before the resampled paper is redrawn crisp. */
const SETTLE_MS = 150;
/** A wheel or trackpad gesture counts as ongoing until this long after its last event. */
const WHEEL_IDLE_MS = 250;

/** `crypto.randomUUID` exists only in secure contexts; a tablet on the dev server's LAN address is not one. */
function newId(): string {
  if (typeof crypto.randomUUID === "function" && window.isSecureContext) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, (n) => n.toString(16).padStart(2, "0")).join("");
}

export type CanvasOptions = {
  host: HTMLElement;
  paper: HTMLCanvasElement;
  live: HTMLCanvasElement;
  wet: HTMLCanvasElement;
  getTool: () => CanvasTool;
  getSelectedId: () => string | null;
  /** Read once at pen-down; changing settings mid-stroke does not alter the stroke. */
  getPen: () => Pen;
  /** Canvas setting. Read per event so it applies without rebinding. */
  getFingerDraws: () => boolean;
  /** A chip armed by a tap. Read per pointerdown. */
  getArmed: () => Placeable | null;
  clearArmed: () => void;
  onSelect: (id: string | null) => void;
  onRemoved: (ids: string[]) => void;
  /** Over-limit canvases pan and zoom, and do not edit. */
  getReadOnly?: () => boolean;
};

export type CanvasHandle = {
  dispose: () => void;
  repaint: () => void;
  zoomStep: (dir: 1 | -1) => void;
  zoomReset: () => void;
  placeQuickAdd: (shapeId: string) => void;
  cancelQuickAdd: () => void;
};

type Gesture =
  | { kind: "idle" }
  | {
      kind: "draw";
      id: number;
      touch: boolean;
      pts: StrokePt[];
      t0Stamp: number;
      t0: number;
      last: ScreenPt;
      size: number;
      color: string;
      style: StrokeStyle;
      opacity: number;
    }
  | { kind: "erase"; id: number; touch: boolean; last: WorldPt; hits: Set<Item> }
  | { kind: "pan"; id: number; touch: boolean; last: ScreenPt }
  | {
      kind: "select";
      id: number;
      touch: boolean;
      origin: ScreenPt;
      world: WorldPt;
      target: string | null;
      targetKind: "node" | "stroke" | "edge" | "empty";
      moved: boolean;
      dragging: boolean;
      origins: { id: string; x: number; y: number }[] | null;
      box: Rect | null;
    }
  | { kind: "connect"; id: number; touch: boolean; fromId: string; side: Side; at: WorldPt };

type Pinch = { ids: [number, number]; anchor: WorldPt; dist0: number; zoom0: number };

type PointerLike = {
  clientX: number;
  clientY: number;
  pressure: number;
  pointerType: string;
  timeStamp: number;
  tiltX?: number;
  tiltY?: number;
  altitudeAngle?: number;
};

export function bindCanvas(o: CanvasOptions): CanvasHandle {
  const { host, paper, live, wet } = o;
  const paperCtx = paper.getContext("2d");
  const liveCtx = live.getContext("2d");
  const wetCtx = wet.getContext("2d", { desynchronized: true });
  if (!paperCtx || !liveCtx || !wetCtx) throw new Error("2D canvas unavailable");

  let dpr = 1;
  let cssW = 0;
  let cssH = 0;
  let rect = host.getBoundingClientRect();
  let gesture: Gesture = { kind: "idle" };
  let paperPending: "none" | "view" | "full" = "none";
  /** The viewport the paper's pixels currently show. */
  let painted: Viewport | null = null;
  let settleTimer = 0;
  const scratch = document.createElement("canvas");
  const scratchCtx = scratch.getContext("2d");
  if (!scratchCtx) throw new Error("2D canvas unavailable");
  let spaceDown = false;
  let penDown = false;
  let penSeen = false;
  let penHovering = false;
  /** `-Infinity` until a pen lifts, so the grace window cannot trip at page load. */
  let lastPenUp = -Infinity;
  /** Independent of the pen stroke, so a pinch is never cancelled in order to draw. */
  let pinch: Pinch | null = null;
  let wheeling = false;
  const touches = new Map<number, ScreenPt>();
  const hidden = new Set<Item>();
  let debugPalm = false;
  try {
    debugPalm = localStorage.getItem("ic-palm-log") === "1";
  } catch {
    debugPalm = false;
  }

  /** The input boundary: client px → screen px. World conversion happens right after, once. */
  const local = (e: { clientX: number; clientY: number }): ScreenPt => screenPt(e.clientX - rect.left, e.clientY - rect.top);

  /** Node ids chosen with the select tool. Strokes still go through the properties panel. */
  let nodeIds: string[] = [];
  let edgeId: string | null = null;
  let moveGuides: Guide[] = [];
  const publishSel = (): void => setDiagramSelection(nodeIds, edgeId);
  const syncChrome = (): void => {
    const g = gesture;
    setDiagramChrome({
      dragging: g.kind === "select" && g.dragging,
      marquee: g.kind === "select" && g.targetKind === "empty" && g.moved,
      connecting: g.kind === "connect",
    });
  };
  /** Fine pointers reveal the node under the cursor. A coarse pointer reveals the selection. */
  let hoverId: string | null = null;
  let portCoarse = false;
  /** Items lifted off paper for the current wire or node drag. Paper stays still; live redraws these. */
  let motionHide: Set<string> | null = null;
  let motionFrame = 0;
  let motionAt: ScreenPt | null = null;
  /** Last completed node tap. A second tap on the same id within 320ms opens the editor. */
  let lastTap: LastTap = null;
  const nodeSet = (): ReadonlySet<string> => new Set(nodeIds);
  let kickLive = (): void => {};

  const selectedStroke = (): Stroke | null => {
    const id = o.getSelectedId();
    const item = id ? getScene().items.find((entry) => entry.id === id) : undefined;
    return item?.type === "stroke" ? item : null;
  };

  const visibleItems = (): Item[] => {
    const items = getScene().items;
    return hidden.size ? items.filter((i) => !hidden.has(i)) : items;
  };

  const currentLive = (now = performance.now()): LiveView => ({
    session: liveSession(),
    selectedEdge: edgeId,
    reduced: prefersReducedMotion(),
    now,
  });

  const sceneMotion = () => {
    const base = paperMotion(visibleItems(), currentLive());
    if (!motionHide || motionHide.size === 0) return base;
    const hide = new Set(base.hide);
    for (const id of motionHide) hide.add(id);
    return { hide, keep: base.keep, underlay: base.underlay };
  };

  const connectAim = () => {
    const g = gesture;
    if (g.kind !== "connect") return null;
    const from = getScene().items.find((entry) => entry.id === g.fromId);
    if (from?.type !== "node") return null;
    const v = getScene().viewport;
    const radius = (g.touch ? PORT_HIT.coarse : PORT_HIT.fine) / v.zoom;
    const port = topmostPort(getScene().items, g.at, radius);
    const aimed = port && port.id !== from.id ? getScene().items.find((entry) => entry.id === port.id) : pickSelectable(getScene().items, g.at, ERASER_PX / v.zoom);
    if (aimed?.type === "node" && aimed.id !== from.id) {
      return {
        points: routeNodes(from, aimed, g.side, port && port.id === aimed.id ? port.side : null),
        target: aimed,
        snapped: true,
      };
    }
    return { points: [portPoint(from, g.side), g.at], target: null, snapped: false };
  };

  const paintMotionLayer = (): void => {
    const aim = connectAim();
    if ((!motionHide || motionHide.size === 0) && !aim) return;
    const items = visibleItems();
    const v = getScene().viewport;
    const nodes = nodesById(items);
    const palette = chipPalette();
    applyView(liveCtx, v, dpr);
    if (motionHide) {
      for (const item of items) {
        if (!motionHide.has(item.id)) continue;
        drawItem(liveCtx, item, nodes, palette);
      }
      liveCtx.save();
      liveCtx.strokeStyle = "#6965db";
      liveCtx.lineWidth = 1.5 / v.zoom;
      liveCtx.setLineDash([4 / v.zoom, 3 / v.zoom]);
      for (const item of items) {
        if (item.type !== "node" || !motionHide.has(item.id) || !nodeIds.includes(item.id)) continue;
        const pad = 4 / v.zoom;
        liveCtx.strokeRect(item.x - pad, item.y - pad, NODE_W + pad * 2, NODE_H + pad * 2);
      }
      liveCtx.restore();
    }
    if (aim) {
      if (aim.target) drawConnectOutline(liveCtx, aim.target, v.zoom);
      drawRoute(liveCtx, aim.points, palette.wire, 1.5, !aim.snapped);
    }
  };

  const paintLiveNow = (now = performance.now()): void => {
    paintLive(liveCtx, { ...getScene(), items: visibleItems() }, dpr, currentLive(now));
    paintMotionLayer();
  };

  const paintPaperNow = (): void => {
    const scene = getScene();
    const v = scene.viewport;
    paintPaper(
      paperCtx,
      { ...scene, items: visibleItems() },
      dpr,
      { minX: v.x, minY: v.y, maxX: v.x + cssW / v.zoom, maxY: v.y + cssH / v.zoom },
      selectedStroke(),
      nodeSet(),
      edgeId,
      sceneMotion(),
    );
    paintDiagram(paperCtx);
    painted = v;
    window.clearTimeout(settleTimer);
    paintLiveNow();
    kickLive();
  };

  /** Repaints a device-pixel rect of the paper at the painted viewport. */
  const paintDeviceRect = (x0: number, y0: number, x1: number, y1: number): void => {
    if (!painted || x1 <= x0 || y1 <= y0) return;
    const k = painted.zoom * dpr;
    const region = { minX: painted.x + x0 / k, minY: painted.y + y0 / k, maxX: painted.x + x1 / k, maxY: painted.y + y1 / k };
    paintRegion(paperCtx, visibleItems(), painted, dpr, region, selectedStroke(), nodeSet(), edgeId, sceneMotion());
  };

  /**
   * Moves the pixels already on paper to the new viewport and rasterizes only what was exposed.
   * Whole-pixel pans stay exact; zooms and sub-pixel pans show a resampled copy until the view settles.
   */
  const shiftPaper = (): void => {
    const from = painted;
    const to = getScene().viewport;
    if (!from) return paintPaperNow();
    const W = paper.width;
    const H = paper.height;
    const s = to.zoom / from.zoom;
    const ox = (from.x - to.x) * to.zoom * dpr;
    const oy = (from.y - to.y) * to.zoom * dpr;
    const whole = (n: number): boolean => Math.abs(n - Math.round(n)) < 1e-3;
    const exact = s === 1 && whole(ox) && whole(oy);
    const dx = exact ? Math.round(ox) : ox;
    const dy = exact ? Math.round(oy) : oy;
    const cx0 = Math.max(0, Math.ceil(dx));
    const cy0 = Math.max(0, Math.ceil(dy));
    const cx1 = Math.min(W, Math.floor(dx + W * s));
    const cy1 = Math.min(H, Math.floor(dy + H * s));
    if (cx1 - cx0 < 2 || cy1 - cy0 < 2) return paintPaperNow();
    if (scratch.width !== W || scratch.height !== H) {
      scratch.width = W;
      scratch.height = H;
    } else {
      scratchCtx.clearRect(0, 0, W, H);
    }
    scratchCtx.drawImage(paper, 0, 0);
    clearCanvas(paperCtx);
    paperCtx.drawImage(scratch, dx, dy, W * s, H * s);
    painted = to;
    paintDeviceRect(0, 0, cx0 + 1, H);
    paintDeviceRect(cx1 - 1, 0, W, H);
    paintDeviceRect(cx0, 0, cx1, cy0 + 1);
    paintDeviceRect(cx0, cy1 - 1, cx1, H);
    window.clearTimeout(settleTimer);
    if (!exact) settleTimer = window.setTimeout(schedulePaper, SETTLE_MS);
    paintLiveNow();
  };

  const flushPaper = (): void => {
    const kind = paperPending;
    paperPending = "none";
    if (kind === "full") paintPaperNow();
    else if (kind === "view") shiftPaper();
  };

  const queuePaper = (kind: "view" | "full"): void => {
    if (paperPending === "full") return;
    const queued = paperPending !== "none";
    paperPending = kind;
    if (!queued) requestAnimationFrame(flushPaper);
  };

  const schedulePaper = (): void => queuePaper("full");

  const portNodes = (): { node: Node; coarse: boolean }[] => {
    if (o.getTool() !== "select" || gesture.kind === "connect" || connectPhase()) return [];
    const items = getScene().items;
    if (portCoarse) {
      return nodeIds.flatMap((id) => {
        const item = items.find((entry) => entry.id === id);
        return item?.type === "node" ? [{ node: item, coarse: true }] : [];
      });
    }
    if (!hoverId) return [];
    const item = items.find((entry) => entry.id === hoverId);
    return item?.type === "node" ? [{ node: item, coarse: false }] : [];
  };

  /** Ports, the marquee, and alignment guides. Drawn above the scene. The in-progress wire lives on the live layer. */
  const paintDiagram = (ctx: CanvasRenderingContext2D): void => {
    const ports = portNodes();
    const marquee = gesture.kind === "select" ? gesture.box : null;
    const fromId = connectPhase()?.from ?? null;
    const source = fromId ? getScene().items.find((entry) => entry.id === fromId) : undefined;
    const outline = source?.type === "node" ? source : null;
    if (ports.length === 0 && !marquee && moveGuides.length === 0 && !outline) return;
    const v = getScene().viewport;
    const palette = chipPalette();
    applyView(ctx, v, dpr);
    for (const port of ports) drawPorts(ctx, port.node, v.zoom, port.coarse, palette);
    if (marquee) drawMarquee(ctx, marquee, v.zoom);
    if (moveGuides.length > 0) drawGuides(ctx, moveGuides, v, cssW, cssH);
    if (outline) drawConnectOutline(ctx, outline, v.zoom);
  };

  const paintWetNow = (predicted: StrokePt[] = []): void => {
    if (gesture.kind === "draw") {
      paintWet(wetCtx, getScene().viewport, dpr, gesture.pts, predicted, gesture);
      return;
    }
    clearCanvas(wetCtx);
    paintDiagram(wetCtx);
  };

  /** Coalesced pencil samples arrive faster than a frame. One wet paint per frame is enough. */
  let wetFrame = 0;
  let wetPredicted: StrokePt[] = [];
  const requestWet = (predicted: StrokePt[]): void => {
    wetPredicted = predicted;
    if (wetFrame) return;
    wetFrame = requestAnimationFrame(() => {
      wetFrame = 0;
      paintWetNow(wetPredicted);
    });
  };
  const cancelWet = (): void => {
    if (!wetFrame) return;
    cancelAnimationFrame(wetFrame);
    wetFrame = 0;
  };

  const resize = (): void => {
    rect = host.getBoundingClientRect();
    dpr = window.devicePixelRatio || 1;
    cssW = Math.max(1, Math.round(rect.width));
    cssH = Math.max(1, Math.round(rect.height));
    for (const canvas of [paper, live, wet]) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    paintPaperNow();
    paintWetNow();
  };

  let liveFrame = 0;
  let motionStamp = "";
  const stampMotion = (view: LiveView): string => {
    const motion = sceneMotion();
    return `${view.session.kind}|${[...motion.hide].join(",")}|${motion.keep ? [...motion.keep].join(",") : ""}|${[...motion.underlay].join(",")}`;
  };
  const tickLive = (now: number): void => {
    liveFrame = 0;
    const view = currentLive(now);
    if (view.session.kind === "replay" && liveTime(view) >= replayDuration(visibleItems())) {
      stopLive();
      return;
    }
    const stamp = stampMotion(view);
    if (stamp !== motionStamp) {
      motionStamp = stamp;
      schedulePaper();
    } else {
      paintLiveNow(now);
    }
    if (liveHasWork(view, visibleItems())) liveFrame = requestAnimationFrame(tickLive);
  };
  kickLive = (): void => {
    if (!liveFrame) liveFrame = requestAnimationFrame(tickLive);
  };

  const pressureOf = (e: PointerLike): number => {
    if (e.pointerType === "mouse") return 0.5;
    if (e.pointerType === "touch" && e.pressure === 0) return 0.5;
    return e.pressure;
  };

  const sample = (e: PointerLike, t0Stamp: number): StrokePt => {
    const w = toWorld(local(e), getScene().viewport);
    return strokePt(w.x, w.y, pressureOf(e), e.timeStamp - t0Stamp, readAltitude(e));
  };

  const capture = (e: PointerEvent): void => {
    try {
      host.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic or already released pointer */
    }
  };

  const attachedIds = (ids: ReadonlySet<string>): Set<string> => {
    const hide = new Set(ids);
    for (const item of getScene().items) {
      if (item.type === "edge" && (ids.has(item.from) || ids.has(item.to))) hide.add(item.id);
    }
    return hide;
  };

  const liftMotion = (ids: Set<string>): void => {
    motionHide = ids;
    paintPaperNow();
  };

  const dropMotion = (): void => {
    if (motionFrame) {
      cancelAnimationFrame(motionFrame);
      motionFrame = 0;
    }
    motionAt = null;
    if (!motionHide) return;
    motionHide = null;
    paintPaperNow();
  };

  const applyMotion = (s: ScreenPt): void => {
    const g = gesture;
    if (g.kind === "connect") {
      g.at = toWorld(s, getScene().viewport);
      paintLiveNow();
      paintWetNow();
      return;
    }
    if (g.kind !== "select") return;
    if (!g.moved && movedPast(s.x - g.origin.x, s.y - g.origin.y)) g.moved = true;
    if (!g.moved) return;
    if (g.targetKind === "empty") {
      g.box = rectBetween(g.world, toWorld(s, getScene().viewport));
      paintWetNow();
      return;
    }
    if (g.targetKind !== "node" || !g.target) return;
    if (!g.dragging) {
      if (!nodeIds.includes(g.target)) nodeIds = eShiftDrag ? [...nodeIds, g.target] : [g.target];
      edgeId = null;
      publishSel();
      const origins = nodeIds.flatMap((id) => {
        const item = getScene().items.find((entry) => entry.id === id);
        return item?.type === "node" ? [{ id, x: item.x, y: item.y }] : [];
      });
      const lead = origins.filter((origin) => origin.id === g.target);
      g.origins = [...lead, ...origins.filter((origin) => origin.id !== g.target)];
      g.dragging = true;
      liftMotion(attachedIds(new Set(g.origins.map((origin) => origin.id))));
    }
    dragSelection(g, s);
    paintLiveNow();
    paintWetNow();
  };

  let eShiftDrag = false;

  const scheduleMotion = (s: ScreenPt, shift: boolean): void => {
    motionAt = s;
    eShiftDrag = shift;
    if (motionFrame) return;
    motionFrame = requestAnimationFrame(() => {
      motionFrame = 0;
      if (motionAt) applyMotion(motionAt);
    });
  };

  const flushMotion = (): void => {
    if (motionFrame) {
      cancelAnimationFrame(motionFrame);
      motionFrame = 0;
    }
    if (motionAt) applyMotion(motionAt);
    motionAt = null;
  };

  /** Drops the in-progress gesture. Nothing is committed, so a palm stroke never reaches undo. */
  const cancelGesture = (): void => {
    cancelWet();
    if (gesture.kind === "erase") {
      for (const item of gesture.hits) hidden.delete(item);
      schedulePaper();
    }
    if (gesture.kind === "select" && gesture.dragging && gesture.origins) restoreOrigins(gesture.origins);
    dropMotion();
    gesture = { kind: "idle" };
    clearCanvas(wetCtx);
    paintLiveNow();
  };

  const palmNow = (): PalmView => ({
    penSeen,
    penDown,
    penHovering,
    lastPenUp,
    touchCount: touches.size,
    fingerDraws: o.getFingerDraws(),
  });

  const logPalm = (e: PointerEvent): void => {
    if (!debugPalm) return;
    console.info("[palm]", e.type, {
      pointerType: e.pointerType,
      pointerId: e.pointerId,
      width: e.width,
      height: e.height,
      pressure: e.pressure,
      buttons: e.buttons,
      touches: touches.size,
    });
  };

  /**
   * A finger stroke or pan already underway was the palm arriving first.
   * Runs on every pen-down and on the transition into hover, not inside a timing window.
   */
  const discardSingleTouch = (): void => {
    if (gesture.kind === "idle") return;
    if (!discardsTouchGesture(gesture.touch, o.getFingerDraws())) return;
    cancelGesture();
  };

  const releaseTouch = (id: number): void => {
    touches.delete(id);
    try {
      host.releasePointerCapture(id);
    } catch {
      /* not captured */
    }
  };

  /** Forgets palm contacts. A live pinch, and a stroke finger-draws chose to keep, stay. */
  const releaseLooseTouches = (): void => {
    const keep = new Set(pinch?.ids ?? []);
    if (gesture.kind !== "idle") keep.add(gesture.id);
    for (const id of [...touches.keys()]) {
      if (!keep.has(id)) releaseTouch(id);
    }
  };

  const notePenDown = (): void => {
    penSeen = true;
    penDown = true;
    penHovering = false;
    discardSingleTouch();
    releaseLooseTouches();
  };

  const syncInteracting = (): void => setInteracting(wheeling || gesture.kind !== "idle" || pinch !== null);

  const noteHover = (hovering: boolean): void => {
    penSeen = true;
    if (penDown) return;
    if (hovering === penHovering) return;
    penHovering = hovering;
    if (hovering) discardSingleTouch();
    else lastPenUp = performance.now();
    syncInteracting();
  };

  const startPinch = (): void => {
    const [a, b] = [...touches.entries()];
    if (!a || !b) return;
    const mid = screenPt((a[1].x + b[1].x) / 2, (a[1].y + b[1].y) / 2);
    const v = getScene().viewport;
    pinch = {
      ids: [a[0], b[0]],
      anchor: toWorld(mid, v),
      dist0: Math.max(1, Math.hypot(a[1].x - b[1].x, a[1].y - b[1].y)),
      zoom0: v.zoom,
    };
  };

  const applyPinch = (): void => {
    if (!pinch) return;
    const a = touches.get(pinch.ids[0]);
    const b = touches.get(pinch.ids[1]);
    if (!a || !b) return;
    const zoom = clampZoom((pinch.zoom0 * Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))) / pinch.dist0);
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    setViewport({ x: pinch.anchor.x - mx / zoom, y: pinch.anchor.y - my / zoom, zoom });
  };

  const inkTraces: { pointerType: string; size: number; style: string; pts: { x: number; y: number; p: number; t: number; alt: number }[] }[] = [];
  /** Dev recording. Set localStorage `ic-ink-trace` to `1`, draw, then copy `window.__inkTraces`. */
  const recordTrace = (g: Extract<Gesture, { kind: "draw" }>, pointerType: string): void => {
    let on = false;
    try {
      on = localStorage.getItem("ic-ink-trace") === "1";
    } catch {
      on = false;
    }
    if (!on) return;
    inkTraces.push({
      pointerType,
      size: g.size,
      style: g.style,
      pts: g.pts.map((p) => ({ x: p.x, y: p.y, p: p.p, t: p.t, alt: p.alt })),
    });
    (window as unknown as { __inkTraces: typeof inkTraces }).__inkTraces = inkTraces;
  };

  const commitStroke = (g: Extract<Gesture, { kind: "draw" }>): void => {
    const scene = getScene();
    const last = g.pts[g.pts.length - 1]!;
    const stroke: Stroke = {
      type: "stroke",
      id: newId(),
      pts: g.pts,
      color: g.color,
      size: g.size,
      style: g.style,
      opacity: g.opacity,
      t0: g.t0,
      t1: g.t0 + last.t,
    };
    commit({ kind: "add", entries: [{ item: stroke, index: scene.items.length }] });
    if (paperPending === "none" && painted === scene.viewport) {
      applyView(paperCtx, scene.viewport, dpr);
      drawItem(paperCtx, stroke);
    } else {
      schedulePaper();
    }
    clearCanvas(wetCtx);
  };

  const beginTool = (e: PointerEvent, s: ScreenPt, touch: boolean): void => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (gesture.kind !== "idle") return;
    e.preventDefault();
    capture(e);
    const tool: CanvasTool = o.getReadOnly?.() ? "pan" : spaceDown ? "pan" : o.getTool();
    const v = getScene().viewport;
    if (connectPhase() && tool === "pan") cancelConnect();
    if (tool !== "pan" && connectPhase()) {
      const w = toWorld(s, v);
      const hit = pickSelectable(getScene().items, w, ERASER_PX / v.zoom);
      lastTap = null;
      const result = takeConnectTap(hit?.type === "node" ? hit.id : null);
      if (result === "armed" && hit?.type === "node") {
        nodeIds = [hit.id];
        edgeId = null;
        publishSel();
        o.onSelect(null);
      }
      schedulePaper();
      return;
    }
    if (tool === "pan") {
      gesture = { kind: "pan", id: e.pointerId, touch, last: s };
    } else if (tool === "pencil") {
      const pen = o.getPen();
      gesture = {
        kind: "draw",
        id: e.pointerId,
        touch,
        pts: [],
        t0Stamp: e.timeStamp,
        t0: Date.now(),
        last: s,
        size: pen.px / v.zoom,
        color: pen.color,
        style: pen.style,
        opacity: pen.opacity,
      };
      gesture.pts.push(sample(e, e.timeStamp));
      paintWetNow();
    } else if (tool === "eraser") {
      const w = toWorld(s, v);
      gesture = { kind: "erase", id: e.pointerId, touch, last: w, hits: new Set() };
      eraseTo(w);
    } else {
      const w = toWorld(s, v);
      const port = topmostPort(getScene().items, w, (touch ? PORT_HIT.coarse : PORT_HIT.fine) / v.zoom);
      if (port) {
        lastTap = null;
        gesture = { kind: "connect", id: e.pointerId, touch, fromId: port.id, side: port.side, at: w };
        const edges = new Set<string>();
        for (const item of getScene().items) {
          if (item.type === "edge" && (item.from === port.id || item.to === port.id)) edges.add(item.id);
        }
        liftMotion(edges);
        paintLiveNow();
        paintWetNow();
        return;
      }
      const hit = pickTarget(getScene().items, w, ERASER_PX / v.zoom, v.zoom);
      if ((hit?.type === "node" || hit?.type === "edge") && !e.shiftKey && isDoubleTap(lastTap, hit.id, performance.now())) {
        lastTap = null;
        if (hit.type === "node") {
          nodeIds = [hit.id];
          edgeId = null;
          publishSel();
          o.onSelect(null);
          openEditor(hit.id, "title");
        } else {
          nodeIds = [];
          edgeId = hit.id;
          publishSel();
          openLabelEditor(hit.id);
        }
        schedulePaper();
        return;
      }
      gesture = {
        kind: "select",
        id: e.pointerId,
        touch,
        origin: s,
        world: w,
        target: hit?.id ?? null,
        targetKind: hit?.type === "node" || hit?.type === "stroke" || hit?.type === "edge" ? hit.type : "empty",
        moved: false,
        dragging: false,
        origins: null,
        box: null,
      };
    }
  };

  const restoreOrigins = (origins: { id: string; x: number; y: number }[]): void => {
    for (const origin of origins) {
      const item = getScene().items.find((entry) => entry.id === origin.id);
      if (item?.type === "node") {
        item.x = origin.x;
        item.y = origin.y;
      }
    }
  };

  const dragSelection = (g: Extract<Gesture, { kind: "select" }>, s: ScreenPt): void => {
    if (!g.origins) return;
    const w = toWorld(s, getScene().viewport);
    const rawDx = w.x - g.world.x;
    const rawDy = w.y - g.world.y;
    const proposed = g.origins.map((origin) => ({ x: origin.x + rawDx, y: origin.y + rawDy }));
    const moving = new Set(g.origins.map((origin) => origin.id));
    const still = getScene().items.flatMap((item) => (item.type === "node" && !moving.has(item.id) ? [{ x: item.x, y: item.y }] : []));
    const snap = snapMove(proposed, still);
    moveGuides = snap.guides;
    g.origins.forEach((origin, i) => {
      const item = getScene().items.find((entry) => entry.id === origin.id);
      const at = proposed[i];
      if (item?.type === "node" && at) {
        item.x = at.x + snap.dx;
        item.y = at.y + snap.dy;
      }
    });
  };

  const commitSelect = (g: Extract<Gesture, { kind: "select" }>, e: PointerEvent): void => {
    const shift = e.shiftKey;
    if (g.dragging && g.origins) {
      const entries = g.origins.flatMap((origin) => {
        const item = getScene().items.find((entry) => entry.id === origin.id);
        if (item?.type !== "node" || (item.x === origin.x && item.y === origin.y)) return [];
        return [{ id: origin.id, fromX: origin.x, fromY: origin.y, toX: item.x, toY: item.y }];
      });
      moveGuides = [];
      if (entries.length > 0) commit({ kind: "move", entries });
      else schedulePaper();
      lastTap = null;
      return;
    }
    if (g.targetKind === "empty" && g.moved) {
      const box = rectBetween(g.world, toWorld(local(e), getScene().viewport));
      nodeIds = selectionAfterMarquee(nodeIds, nodesTouching(getScene().items, box), shift);
      edgeId = null;
      publishSel();
      o.onSelect(null);
      lastTap = null;
    } else if (!g.moved && g.targetKind === "node" && g.target) {
      nodeIds = selectionAfterClick(nodeIds, g.target, shift);
      edgeId = null;
      publishSel();
      o.onSelect(null);
    } else if (!g.moved && g.targetKind === "edge" && g.target) {
      nodeIds = [];
      edgeId = g.target;
      publishSel();
      o.onSelect(null);
    } else if (!g.moved && g.targetKind === "stroke" && g.target) {
      nodeIds = [];
      edgeId = null;
      publishSel();
      o.onSelect(g.target);
    } else if (!g.moved && !shift) {
      nodeIds = [];
      edgeId = null;
      publishSel();
      o.onSelect(null);
    } else {
      if (!g.moved) lastTap = null;
      return;
    }
    if (!g.moved && !shift && (g.targetKind === "node" || g.targetKind === "edge") && g.target) {
      lastTap = recordTap(lastTap, g.target, performance.now());
    } else if (!g.moved) lastTap = null;
    schedulePaper();
  };

  const onDown = (e: PointerEvent): void => {
    if (!(e.target instanceof HTMLCanvasElement)) return;
    if (editorSession()) {
      commitEditor();
      schedulePaper();
    }
    const armed = o.getArmed();
    if (armed) {
      o.clearArmed();
      const w = toWorld(local(e), getScene().viewport);
      placeChip(armed, w.x, w.y);
      e.preventDefault();
      return;
    }
    logPalm(e);
    const s = local(e);
    const touch = e.pointerType === "touch";
    if (e.pointerType === "pen") notePenDown();
    if (touch) {
      touches.set(e.pointerId, s);
      capture(e);
      if (touches.size >= 2) {
        if (gesture.kind !== "idle" && gesture.touch) cancelGesture();
        if (connectPhase()) cancelConnect();
        if (!pinch) startPinch();
        return;
      }
      const decision = singleTouch(palmNow(), performance.now());
      if (decision === "drop") {
        e.preventDefault();
        return;
      }
      if (decision === "pan") {
        if (gesture.kind !== "idle") return;
        e.preventDefault();
        if (connectPhase()) cancelConnect();
        gesture = { kind: "pan", id: e.pointerId, touch: true, last: s };
        return;
      }
    }
    beginTool(e, s, touch);
  };

  const eraseTo = (w: WorldPt): void => {
    if (gesture.kind !== "erase") return;
    const v = getScene().viewport;
    const found = hitsAlong(getScene().items, gesture.last, w, ERASER_PX / v.zoom, gesture.hits);
    gesture.last = w;
    if (!found.length) return;
    for (const item of found) {
      gesture.hits.add(item);
      hidden.add(item);
    }
    if (paperPending !== "none" || painted !== v) return schedulePaper();
    const k = v.zoom * dpr;
    for (const item of found) {
      const b = strokeBox(item);
      paintDeviceRect(
        Math.floor((b.minX - v.x) * k) - 1,
        Math.floor((b.minY - v.y) * k) - 1,
        Math.ceil((b.maxX - v.x) * k) + 1,
        Math.ceil((b.maxY - v.y) * k) + 1,
      );
    }
  };

  const trackHover = (e: PointerEvent): void => {
    if (o.getTool() !== "select" || gesture.kind === "connect" || connectPhase()) return;
    if (e.pointerType === "touch") {
      if (!portCoarse) {
        portCoarse = true;
        hoverId = null;
        schedulePaper();
      }
      return;
    }
    const wasCoarse = portCoarse;
    portCoarse = false;
    const v = getScene().viewport;
    const hit = pickSelectable(getScene().items, toWorld(local(e), v), ERASER_PX / v.zoom);
    const id = hit?.type === "node" ? hit.id : null;
    if (id === hoverId && !wasCoarse) return;
    hoverId = id;
    schedulePaper();
    paintWetNow();
  };

  const onMove = (e: PointerEvent): void => {
    if (e.pointerType === "pen" && e.buttons === 0) noteHover(true);
    logPalm(e);
    if (gesture.kind === "idle") trackHover(e);
    if (touches.has(e.pointerId)) touches.set(e.pointerId, local(e));
    if (pinch?.ids.includes(e.pointerId)) applyPinch();
    const g = gesture;
    if (g.kind === "idle" || g.id !== e.pointerId) return;
    const events = (e.getCoalescedEvents?.() ?? []).length ? e.getCoalescedEvents() : [e];
    if (g.kind === "draw") {
      for (const ce of events) {
        const s = local(ce);
        if (Math.hypot(s.x - g.last.x, s.y - g.last.y) < DROP_PX) continue;
        g.last = s;
        g.pts.push(sample(ce, g.t0Stamp));
      }
      const predicted = (e.getPredictedEvents?.() ?? []).map((pe) => sample(pe, g.t0Stamp));
      requestWet(predicted);
    } else if (g.kind === "erase") {
      const v = getScene().viewport;
      for (const ce of events) eraseTo(toWorld(local(ce), v));
    } else if (g.kind === "pan") {
      const s = local(e);
      setViewport(panBy(getScene().viewport, s.x - g.last.x, s.y - g.last.y));
      g.last = s;
    } else if (g.kind === "select" || g.kind === "connect") {
      scheduleMotion(local(e), e.shiftKey);
    }
  };

  /**
   * pointerup and pointercancel share this path. iOS fires pointercancel when the system
   * takes the gesture; that is a clean end, and the stroke in progress is committed.
   */
  const onEnd = (e: PointerEvent): void => {
    cancelWet();
    logPalm(e);
    if (e.pointerType === "pen") {
      penDown = false;
      lastPenUp = performance.now();
    }
    touches.delete(e.pointerId);
    if (pinch?.ids.includes(e.pointerId)) pinch = null;
    const g = gesture;
    if (g.kind === "idle" || g.id !== e.pointerId) return;
    if (g.kind === "select" || g.kind === "connect") flushMotion();
    gesture = { kind: "idle" };
    if (g.kind === "draw") {
      const s = local(e);
      if (Math.hypot(s.x - g.last.x, s.y - g.last.y) >= DROP_PX) g.pts.push(sample(e, g.t0Stamp));
      recordTrace(g, e.pointerType);
      commitStroke(g);
    } else if (g.kind === "erase") {
      if (!g.hits.size) return;
      const items = getScene().items;
      const entries = items.flatMap((item, index) => (g.hits.has(item) ? [{ item, index }] : []));
      for (const item of g.hits) hidden.delete(item);
      commit({ kind: "remove", entries });
      o.onRemoved(entries.map((entry) => entry.item.id));
    } else if (g.kind === "select") {
      if (e.type === "pointercancel" && g.dragging && g.origins) restoreOrigins(g.origins);
      else if (e.type !== "pointercancel") commitSelect(g, e);
      else lastTap = null;
      moveGuides = [];
      dropMotion();
      paintWetNow();
    } else if (g.kind === "connect") {
      if (e.type !== "pointercancel") {
        const v = getScene().viewport;
        const at = toWorld(local(e), v);
        const radius = (g.touch ? PORT_HIT.coarse : PORT_HIT.fine) / v.zoom;
        const port = topmostPort(getScene().items, at, radius);
        const aimed = port && port.id !== g.fromId ? getScene().items.find((entry) => entry.id === port.id) : pickSelectable(getScene().items, at, ERASER_PX / v.zoom);
        if (aimed?.type === "node" && aimed.id !== g.fromId) {
          const edge: Edge = {
            type: "edge",
            id: newId(),
            from: g.fromId,
            to: aimed.id,
            fromSide: g.side,
            toSide: port && port.id === aimed.id ? port.side : null,
            style: "sync",
            label: "",
          };
          motionHide = null;
          commit({ kind: "add", entries: [{ item: edge, index: getScene().items.length }] });
        } else if (!aimed) {
          setQuickAdd({ x: at.x, y: at.y, fromId: g.fromId, fromSide: g.side });
          dropMotion();
        } else {
          dropMotion();
        }
      } else {
        dropMotion();
      }
      paintLiveNow();
      paintWetNow();
    }
  };

  const onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? cssH : 1;
    const v = getScene().viewport;
    if (e.ctrlKey || e.metaKey) {
      setViewport(zoomAt(v, local(e), v.zoom * Math.exp(-e.deltaY * unit * WHEEL_ZOOM)));
    } else {
      setViewport(panBy(v, -e.deltaX * unit, -e.deltaY * unit));
    }
  };

  const typing = (t: EventTarget | null): boolean =>
    t instanceof HTMLElement && (t.isContentEditable || t.tagName === "INPUT" || t.tagName === "TEXTAREA");

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === "Escape" && !typing(e.target)) {
      if (liveSession().kind !== "off") {
        stopLive();
        return;
      }
      if (editorSession()) {
        revertEditor();
        return;
      }
      if (getQuickAdd()) {
        setQuickAdd(null);
        return;
      }
      if (connectPhase()) {
        cancelConnect();
        schedulePaper();
        return;
      }
      if (isPickerOpen()) {
        closePicker();
        return;
      }
      if (gesture.kind === "connect") {
        gesture = { kind: "idle" };
        dropMotion();
        paintWetNow();
      }
      if (gesture.kind === "select" && gesture.dragging && gesture.origins) {
        restoreOrigins(gesture.origins);
        gesture = { kind: "idle" };
        moveGuides = [];
        dropMotion();
        paintWetNow();
      }
      if (nodeIds.length > 0 || edgeId || o.getSelectedId()) {
        nodeIds = [];
        edgeId = null;
        publishSel();
        o.onSelect(null);
        schedulePaper();
      }
    }
    if (o.getReadOnly?.()) return;
    if (!typing(e.target) && !editorSession() && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const step = e.shiftKey ? 80 : 8;
      const nudge =
        e.key === "ArrowLeft" ? [-step, 0] : e.key === "ArrowRight" ? [step, 0] : e.key === "ArrowUp" ? [0, -step] : e.key === "ArrowDown" ? [0, step] : null;
      if (nudge && nodeIds.length > 0) {
        e.preventDefault();
        nudgeSelection(nudge[0]!, nudge[1]!, e.repeat);
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && !e.repeat) {
        const strokeId = o.getSelectedId();
        const stroke = strokeId ? getScene().items.find((entry) => entry.id === strokeId) : undefined;
        if (nodeIds.length > 0 || edgeId) {
          e.preventDefault();
          deleteSelection();
          return;
        }
        if (stroke?.type === "stroke") {
          e.preventDefault();
          const index = getScene().items.indexOf(stroke);
          commit({ kind: "remove", entries: [{ item: stroke, index }] });
          o.onRemoved([stroke.id]);
          o.onSelect(null);
          return;
        }
      }
      if (e.key === "Enter" && !e.repeat) {
        if (nodeIds.length === 1 && !edgeId) {
          e.preventDefault();
          openEditor(nodeIds[0]!, "title");
          return;
        }
        if (edgeId && nodeIds.length === 0) {
          e.preventDefault();
          openLabelEditor(edgeId);
          return;
        }
      }
    }
    if (e.code !== "Space" || typing(e.target)) return;
    e.preventDefault();
    if (!spaceDown) {
      spaceDown = true;
      host.dataset.space = "true";
    }
  };

  const onKeyUp = (e: KeyboardEvent): void => {
    if (e.code !== "Space") return;
    spaceDown = false;
    delete host.dataset.space;
  };

  const stopPlaced = subscribePlaced((node) => {
    nodeIds = [node.id];
    edgeId = null;
    publishSel();
    o.onSelect(null);
    schedulePaper();
  });

  const stopConnect = subscribeConnect(() => schedulePaper());

  const stopLiveSub = subscribeLive(() => {
    motionStamp = "";
    schedulePaper();
    kickLive();
  });

  const stopSel = subscribeDiagram(() => {
    const sel = diagramSelection();
    const same = sel.edge === edgeId && sel.nodes.length === nodeIds.length && sel.nodes.every((id, i) => id === nodeIds[i]);
    if (same) return;
    nodeIds = [...sel.nodes];
    edgeId = sel.edge;
    schedulePaper();
    kickLive();
  });

  const stopDoc = subscribeDoc((change) => {
    if (change !== "viewport" && change !== "append") {
      const live = new Set(getScene().items.map((item) => item.id));
      const nodes = nodeIds.filter((id) => live.has(id));
      const edge = edgeId && live.has(edgeId) ? edgeId : null;
      if (nodes.length !== nodeIds.length || edge !== edgeId) {
        nodeIds = nodes;
        edgeId = edge;
        publishSel();
      }
      const from = connectPhase()?.from;
      if (from && !live.has(from)) cancelConnect();
    }
    if (change === "viewport") queuePaper("view");
    else if (change !== "append") schedulePaper();
    if (change === "viewport" && (gesture.kind === "draw" || gesture.kind === "select" || gesture.kind === "connect")) paintWetNow();
    if (change !== "viewport") kickLive();
  });

  let wheelTimer = 0;
  const down = (e: PointerEvent): void => {
    onDown(e);
    syncChrome();
    syncInteracting();
  };
  const end = (e: PointerEvent): void => {
    onEnd(e);
    syncChrome();
    syncInteracting();
  };
  const wheel = (e: WheelEvent): void => {
    onWheel(e);
    wheeling = true;
    syncInteracting();
    window.clearTimeout(wheelTimer);
    wheelTimer = window.setTimeout(() => {
      wheeling = false;
      syncInteracting();
    }, WHEEL_IDLE_MS);
  };

  /**
   * iPadOS Scribble, text selection and double-tap handling run on touch events, not pointer events.
   * Left alone they treat quick Apple Pencil strokes as handwriting and swallow the next stroke.
   * Pointer events still fire; only the browser's own gestures are cancelled, and only over the canvas
   * so the zoom buttons still get their clicks.
   */
  const blockNativeTouch = (e: TouchEvent): void => {
    if (e.target instanceof HTMLCanvasElement && e.cancelable) e.preventDefault();
  };
  const blockNativeGesture = (e: Event): void => e.preventDefault();
  /** Hover is whatever the browser sends. Devices without it never fire these, and pen-down still cancels a palm stroke. */
  const onOver = (e: PointerEvent): void => {
    if (e.pointerType !== "pen") return;
    logPalm(e);
    noteHover(true);
  };
  const onLeave = (e: PointerEvent): void => {
    const next = e.relatedTarget;
    const left = !(next instanceof Node && host.contains(next));
    if (e.pointerType === "pen") {
      logPalm(e);
      if (left) noteHover(false);
    }
    if (left && hoverId) {
      hoverId = null;
      schedulePaper();
      paintWetNow();
    }
  };

  const ro = new ResizeObserver(resize);
  ro.observe(host);
  host.addEventListener("touchstart", blockNativeTouch, { passive: false });
  host.addEventListener("touchmove", blockNativeTouch, { passive: false });
  host.addEventListener("touchend", blockNativeTouch, { passive: false });
  host.addEventListener("gesturestart", blockNativeGesture);
  host.addEventListener("dblclick", blockNativeGesture);
  const onGuard = (e: PointerEvent): void => guardPointerDown(e.target);
  host.addEventListener("pointerdown", onGuard, true);
  host.addEventListener("pointerdown", down);
  const move = (e: PointerEvent): void => {
    onMove(e);
    syncChrome();
  };
  host.addEventListener("pointermove", move);
  host.addEventListener("pointerup", end);
  host.addEventListener("pointercancel", end);
  host.addEventListener("pointerover", onOver);
  host.addEventListener("pointerout", onLeave);
  host.addEventListener("wheel", wheel, { passive: false });
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  resize();
  kickLive();

  const zoomAround = (zoom: number): void => {
    setViewport(zoomAt(getScene().viewport, screenPt(cssW / 2, cssH / 2), zoom));
  };

  return {
    dispose: () => {
      stopDoc();
      stopSel();
      stopLiveSub();
      stopConnect();
      stopPlaced();
      stopLive();
      if (liveFrame) cancelAnimationFrame(liveFrame);
      cancelConnect();
      setDiagramSelection([], null);
      setDiagramChrome({ dragging: false, marquee: false, connecting: false });
      window.clearTimeout(settleTimer);
      window.clearTimeout(wheelTimer);
      cancelWet();
      if (motionFrame) cancelAnimationFrame(motionFrame);
      setInteracting(false);
      ro.disconnect();
      host.removeEventListener("touchstart", blockNativeTouch);
      host.removeEventListener("touchmove", blockNativeTouch);
      host.removeEventListener("touchend", blockNativeTouch);
      host.removeEventListener("gesturestart", blockNativeGesture);
      host.removeEventListener("dblclick", blockNativeGesture);
      host.removeEventListener("pointerdown", onGuard, true);
      host.removeEventListener("pointerdown", down);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerup", end);
      host.removeEventListener("pointercancel", end);
      host.removeEventListener("pointerover", onOver);
      host.removeEventListener("pointerout", onLeave);
      host.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    },
    repaint: schedulePaper,
    zoomStep: (dir) => zoomAround(getScene().viewport.zoom * (dir > 0 ? BUTTON_ZOOM : 1 / BUTTON_ZOOM)),
    zoomReset: () => zoomAround(1),
    placeQuickAdd: (shapeId) => {
      const pending = getQuickAdd();
      const choice = BASIC_SHAPES.find((shape) => shape.id === shapeId);
      const from = pending ? getScene().items.find((item) => item.id === pending.fromId) : undefined;
      setQuickAdd(null);
      if (!pending || !choice || from?.type !== "node") return;
      const origin = placeOrigin(pending.x, pending.y);
      const node: Node = {
        type: "node",
        id: newId(),
        x: origin.x,
        y: origin.y,
        kind: "basic",
        icon: choice.icon,
        title: choice.title,
        detail: "",
      };
      const edge: Edge = {
        type: "edge",
        id: newId(),
        from: pending.fromId,
        to: node.id,
        fromSide: pending.fromSide,
        toSide: null,
        style: "sync",
        label: "",
      };
      const index = getScene().items.length;
      commit({
        kind: "add",
        entries: [
          { item: node, index },
          { item: edge, index: index + 1 },
        ],
      });
      nodeIds = [node.id];
      edgeId = null;
      publishSel();
      o.onSelect(null);
      schedulePaper();
    },
    cancelQuickAdd: () => setQuickAdd(null),
  };
}
