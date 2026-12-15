import { clampZoom, panBy, screenPt, toWorld, zoomAt, type ScreenPt, type Viewport, type WorldPt } from "./coords";
import { getScene, setViewport, subscribeDoc } from "./doc";
import { ERASER_PX, hitsAlong, topmostHit } from "./eraser";
import { commit } from "./history";
import { DROP_PX } from "./ink";
import { applyView, clearCanvas, drawItem, paintPaper, paintRegion, paintWet, strokeBox } from "./render";
import { strokePt, type Item, type Stroke, type StrokePt } from "./scene";
import { readAltitude } from "./tilt";

export type CanvasTool = "select" | "pan" | "pencil" | "eraser";

/** Touches are ignored for this long after the pen lifts. */
export const PALM_GRACE_MS = 700;
export const INK_COLOR = "#f0ece4";
/** Pencil width in screen px at the zoom the stroke starts at. */
export const INK_PX = 2.4;
const WHEEL_ZOOM = 0.0025;
const BUTTON_ZOOM = 1.25;
/** Quiet time after a zoom before the resampled paper is redrawn crisp. */
const SETTLE_MS = 150;

export type CanvasOptions = {
  host: HTMLElement;
  paper: HTMLCanvasElement;
  wet: HTMLCanvasElement;
  getTool: () => CanvasTool;
  getSelectedId: () => string | null;
  onSelect: (id: string | null) => void;
  onRemoved: (ids: string[]) => void;
};

export type CanvasHandle = {
  dispose: () => void;
  repaint: () => void;
  zoomStep: (dir: 1 | -1) => void;
  zoomReset: () => void;
};

type Gesture =
  | { kind: "idle" }
  | { kind: "draw"; id: number; touch: boolean; pts: StrokePt[]; t0Stamp: number; t0: number; last: ScreenPt; size: number }
  | { kind: "erase"; id: number; touch: boolean; last: WorldPt; hits: Set<Item> }
  | { kind: "pan"; id: number; touch: boolean; last: ScreenPt }
  | { kind: "pinch"; ids: [number, number]; anchor: WorldPt; dist0: number; zoom0: number };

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
  const { host, paper, wet } = o;
  const paperCtx = paper.getContext("2d");
  const wetCtx = wet.getContext("2d", { desynchronized: true });
  if (!paperCtx || !wetCtx) throw new Error("2D canvas unavailable");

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
  let lastPenUp = -Infinity;
  const touches = new Map<number, ScreenPt>();
  const hidden = new Set<Item>();

  /** The input boundary: client px → screen px. World conversion happens right after, once. */
  const local = (e: { clientX: number; clientY: number }): ScreenPt => screenPt(e.clientX - rect.left, e.clientY - rect.top);

  const selectedStroke = (): Stroke | null => {
    const id = o.getSelectedId();
    return (id && (getScene().items.find((i) => i.id === id) as Stroke | undefined)) || null;
  };

  const visibleItems = (): Item[] => {
    const items = getScene().items;
    return hidden.size ? items.filter((i) => !hidden.has(i)) : items;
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
    );
    painted = v;
    window.clearTimeout(settleTimer);
  };

  /** Repaints a device-pixel rect of the paper at the painted viewport. */
  const paintDeviceRect = (x0: number, y0: number, x1: number, y1: number): void => {
    if (!painted || x1 <= x0 || y1 <= y0) return;
    const k = painted.zoom * dpr;
    const region = { minX: painted.x + x0 / k, minY: painted.y + y0 / k, maxX: painted.x + x1 / k, maxY: painted.y + y1 / k };
    paintRegion(paperCtx, visibleItems(), painted, dpr, region, selectedStroke());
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

  const paintWetNow = (predicted: StrokePt[] = []): void => {
    if (gesture.kind !== "draw") {
      clearCanvas(wetCtx);
      return;
    }
    paintWet(wetCtx, getScene().viewport, dpr, gesture.pts, predicted, INK_COLOR, gesture.size);
  };

  const resize = (): void => {
    rect = host.getBoundingClientRect();
    dpr = window.devicePixelRatio || 1;
    cssW = Math.max(1, Math.round(rect.width));
    cssH = Math.max(1, Math.round(rect.height));
    for (const canvas of [paper, wet]) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    paintPaperNow();
    paintWetNow();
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

  const cancelGesture = (): void => {
    if (gesture.kind === "erase") {
      for (const item of gesture.hits) hidden.delete(item);
      schedulePaper();
    }
    gesture = { kind: "idle" };
    clearCanvas(wetCtx);
  };

  const startPinch = (): void => {
    const [a, b] = [...touches.entries()];
    if (!a || !b) return;
    const mid = screenPt((a[1].x + b[1].x) / 2, (a[1].y + b[1].y) / 2);
    const v = getScene().viewport;
    gesture = {
      kind: "pinch",
      ids: [a[0], b[0]],
      anchor: toWorld(mid, v),
      dist0: Math.max(1, Math.hypot(a[1].x - b[1].x, a[1].y - b[1].y)),
      zoom0: v.zoom,
    };
  };

  const commitStroke = (g: Extract<Gesture, { kind: "draw" }>): void => {
    const scene = getScene();
    const last = g.pts[g.pts.length - 1]!;
    const stroke: Stroke = {
      type: "stroke",
      id: crypto.randomUUID(),
      pts: g.pts,
      color: INK_COLOR,
      size: g.size,
      t0: g.t0,
      t1: g.t0 + last.t,
    };
    commit({ kind: "add", item: stroke, index: scene.items.length });
    if (paperPending === "none" && painted === scene.viewport) {
      applyView(paperCtx, scene.viewport, dpr);
      drawItem(paperCtx, stroke);
    } else {
      schedulePaper();
    }
    clearCanvas(wetCtx);
  };

  const onDown = (e: PointerEvent): void => {
    if (!(e.target instanceof HTMLCanvasElement)) return;
    const s = local(e);
    const touch = e.pointerType === "touch";
    if (e.pointerType === "pen") {
      penSeen = true;
      penDown = true;
      if (gesture.kind === "pinch" || (gesture.kind !== "idle" && gesture.touch)) cancelGesture();
      touches.clear();
    }
    if (touch) {
      if (penDown || e.timeStamp - lastPenUp < PALM_GRACE_MS) return;
      touches.set(e.pointerId, s);
      if (touches.size === 2) {
        cancelGesture();
        capture(e);
        startPinch();
        return;
      }
      if (touches.size > 2 || penSeen) return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (gesture.kind !== "idle") return;
    e.preventDefault();
    capture(e);
    const tool: CanvasTool = spaceDown ? "pan" : o.getTool();
    const v = getScene().viewport;
    if (tool === "pan") {
      gesture = { kind: "pan", id: e.pointerId, touch, last: s };
    } else if (tool === "pencil") {
      gesture = {
        kind: "draw",
        id: e.pointerId,
        touch,
        pts: [],
        t0Stamp: e.timeStamp,
        t0: Date.now(),
        last: s,
        size: INK_PX / v.zoom,
      };
      gesture.pts.push(sample(e, e.timeStamp));
      paintWetNow();
    } else if (tool === "eraser") {
      const w = toWorld(s, v);
      gesture = { kind: "erase", id: e.pointerId, touch, last: w, hits: new Set() };
      eraseTo(w);
    } else {
      const hit = topmostHit(getScene().items, toWorld(s, v), ERASER_PX / v.zoom);
      o.onSelect(hit?.id ?? null);
    }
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

  const onMove = (e: PointerEvent): void => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, local(e));
    const g = gesture;
    if (g.kind === "pinch") {
      const a = touches.get(g.ids[0]);
      const b = touches.get(g.ids[1]);
      if (!a || !b) return;
      const zoom = clampZoom((g.zoom0 * Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))) / g.dist0);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      setViewport({ x: g.anchor.x - mx / zoom, y: g.anchor.y - my / zoom, zoom });
      return;
    }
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
      paintWetNow(predicted);
    } else if (g.kind === "erase") {
      const v = getScene().viewport;
      for (const ce of events) eraseTo(toWorld(local(ce), v));
    } else if (g.kind === "pan") {
      const s = local(e);
      setViewport(panBy(getScene().viewport, s.x - g.last.x, s.y - g.last.y));
      g.last = s;
    }
  };

  /** pointerup and pointercancel take this same path. */
  const onEnd = (e: PointerEvent): void => {
    if (e.pointerType === "pen") {
      penDown = false;
      lastPenUp = e.timeStamp;
    }
    if (touches.delete(e.pointerId) && gesture.kind === "pinch" && gesture.ids.includes(e.pointerId)) {
      gesture = { kind: "idle" };
      return;
    }
    const g = gesture;
    if (g.kind === "idle" || g.kind === "pinch" || g.id !== e.pointerId) return;
    gesture = { kind: "idle" };
    if (g.kind === "draw") {
      const s = local(e);
      if (Math.hypot(s.x - g.last.x, s.y - g.last.y) >= DROP_PX) g.pts.push(sample(e, g.t0Stamp));
      commitStroke(g);
    } else if (g.kind === "erase") {
      if (!g.hits.size) return;
      const items = getScene().items;
      const entries = items.flatMap((item, index) => (g.hits.has(item) ? [{ item, index }] : []));
      for (const item of g.hits) hidden.delete(item);
      commit({ kind: "remove", entries });
      o.onRemoved(entries.map((entry) => entry.item.id));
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

  const stopDoc = subscribeDoc((change) => {
    if (change === "viewport") queuePaper("view");
    else if (change !== "append") schedulePaper();
    if (change === "viewport" && gesture.kind === "draw") paintWetNow();
  });

  const ro = new ResizeObserver(resize);
  ro.observe(host);
  host.addEventListener("pointerdown", onDown);
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerup", onEnd);
  host.addEventListener("pointercancel", onEnd);
  host.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  resize();

  const zoomAround = (zoom: number): void => {
    setViewport(zoomAt(getScene().viewport, screenPt(cssW / 2, cssH / 2), zoom));
  };

  return {
    dispose: () => {
      stopDoc();
      window.clearTimeout(settleTimer);
      ro.disconnect();
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerup", onEnd);
      host.removeEventListener("pointercancel", onEnd);
      host.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    },
    repaint: schedulePaper,
    zoomStep: (dir) => zoomAround(getScene().viewport.zoom * (dir > 0 ? BUTTON_ZOOM : 1 / BUTTON_ZOOM)),
    zoomReset: () => zoomAround(1),
  };
}
