import { panBy } from "./camera";
import { portConnectorGeometry } from "./connectors";
import { pushOp } from "./history";
import { adoptIntoFrames } from "./layout";
import {
  orthogonalRoute,
  portUnderPoint,
  resolvePort,
  strokeBridge,
  worldOutward,
  type PortSide,
} from "./ports";
import { isBindableShape, contentCenter, resolveBindEnd } from "./recognize";
import { markPaperDirty, markSelectionChanged, markWetDirty, newStrokeId, scene } from "./scene";
import { createShapeFromBox } from "./shapes";
import { placeBoxFor } from "./placeSize";
import type { Connector, StampKind, Vec2 } from "./types";
import { useUI } from "../ui/store";
import { noteRecent } from "../ui/arch/recent";

export type QuickAdd = {
  x: number;
  y: number;
  fromId: string;
  fromSide: PortSide | null;
};

export type PortPreview = {
  points: Vec2[];
  targetId: string | null;
  color: string;
  size: number;
};

let hoverId: string | null = null;
let quickAdd: QuickAdd | null = null;
let preview: PortPreview | null = null;
let epoch = 0;
const listeners = new Set<() => void>();

function bump(): void {
  epoch += 1;
  for (const listener of listeners) listener();
}

export function subscribeConnect(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getConnectEpoch(): number {
  return epoch;
}

export function hoverShapeId(): string | null {
  return hoverId;
}

export function setHoverShape(id: string | null): void {
  if (hoverId === id) return;
  hoverId = id;
  bump();
}

export function portPreview(): PortPreview | null {
  return preview;
}

export function setPortPreview(next: PortPreview | null): void {
  preview = next;
  markWetDirty();
}

let portDragging = false;

/** True while a wire is being pulled from a port, so the canvas skips move and resize hit-tests. */
export function isPortDragging(): boolean {
  return portDragging;
}

export function setPortDragging(next: boolean): void {
  portDragging = next;
}

export function currentQuickAdd(): QuickAdd | null {
  return quickAdd;
}

export function openQuickAdd(next: QuickAdd): void {
  quickAdd = next;
  bump();
}

export function clearQuickAdd(): void {
  if (!quickAdd) return;
  quickAdd = null;
  bump();
}

function arrowStyle(): Pick<Connector, "color" | "size" | "dashed" | "startArrow" | "endArrow"> {
  const ui = useUI.getState();
  return {
    color: ui.color,
    size: ui.nibSize,
    dashed: ui.connectorDashed,
    startArrow: ui.connectorEnds === "both" ? "arrow" : "none",
    endArrow: ui.connectorEnds === "none" ? "none" : "arrow",
  };
}

export function makeLink(
  fromId: string,
  toId: string,
  fromSide: PortSide | null,
  toSide: PortSide | null,
): Connector | null {
  if (fromId === toId) return null;
  const from = scene.shapes.find((shape) => shape.id === fromId);
  const to = scene.shapes.find((shape) => shape.id === toId);
  if (!from || !to || !isBindableShape(from) || !isBindableShape(to)) return null;
  return {
    id: newStrokeId(),
    fromId,
    toId,
    fromSide,
    toSide,
    route: "z",
    ...arrowStyle(),
  };
}

export function linkShapes(
  fromId: string,
  toId: string,
  fromSide: PortSide | null,
  toSide: PortSide | null,
): Connector | null {
  const connector = makeLink(fromId, toId, fromSide, toSide);
  if (!connector) return null;
  scene.connectors.push(connector);
  pushOp({ type: "add", item: { bucket: "connectors", value: connector } });
  scene.selectedIds = [connector.id];
  markSelectionChanged();
  markPaperDirty();
  return connector;
}

export function placeConnectedStamp(
  kind: StampKind,
  wx: number,
  wy: number,
  fromId: string,
  fromSide: PortSide | null,
): boolean {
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
  if (!shape) return false;
  scene.shapes.push(shape);
  const connector = makeLink(fromId, shape.id, fromSide, null);
  if (!connector) {
    scene.shapes.pop();
    return false;
  }
  scene.connectors.push(connector);
  adoptIntoFrames();
  noteRecent(kind);
  ui.setStamp(kind);
  pushOp({
    type: "addMany",
    items: [
      { bucket: "shapes", value: shape },
      { bucket: "connectors", value: connector },
    ],
  });
  scene.selectedIds = [shape.id];
  markSelectionChanged();
  markPaperDirty();
  clearQuickAdd();
  return true;
}

export function promoteStroke(points: readonly Vec2[]): boolean {
  const bridge = strokeBridge(points, scene.shapes);
  if (!bridge) return false;
  return linkShapes(bridge.from.id, bridge.to.id, null, null) !== null;
}

export function routePortDrag(
  fromId: string,
  fromSide: PortSide | null,
  wx: number,
  wy: number,
  coarse: boolean,
): { points: Vec2[]; targetId: string | null; toSide: PortSide | null; toId: string | null } {
  const from = scene.shapes.find((shape) => shape.id === fromId);
  if (!from) return { points: [], targetId: null, toSide: null, toId: null };
  const port = portUnderPoint(scene.shapes, wx, wy, scene.camera.scale, coarse, fromId);
  const body = resolveBindEnd(scene.shapes, wx, wy, fromId);
  const toId = port?.id ?? body?.id ?? null;
  const to = toId ? scene.shapes.find((shape) => shape.id === toId) : undefined;
  if (to && isBindableShape(to)) {
    const toSide = port && port.id === to.id ? port.side : null;
    const start = resolvePort(from, fromSide, contentCenter(to));
    const end = resolvePort(to, toSide, contentCenter(from));
    return {
      points: orthogonalRoute(start.point, worldOutward(from, start.side), end.point, worldOutward(to, end.side)),
      targetId: to.id,
      toSide,
      toId: to.id,
    };
  }
  const start = resolvePort(from, fromSide, { x: wx, y: wy });
  const dir = worldOutward(from, start.side);
  const stub = { x: start.point.x + dir.x * 22, y: start.point.y + dir.y * 22 };
  return { points: [start.point, stub, { x: wx, y: wy }], targetId: null, toSide: null, toId: null };
}

export function showPortDrag(fromId: string, fromSide: PortSide | null, wx: number, wy: number, coarse: boolean): void {
  const route = routePortDrag(fromId, fromSide, wx, wy, coarse);
  const ui = useUI.getState();
  setPortPreview({
    points: route.points,
    targetId: route.targetId,
    color: ui.color,
    size: ui.nibSize,
  });
}

/** Nudge the camera while a port drag sits in the viewport margin. Returns true when it panned. */
export function panIfAtEdge(localX: number, localY: number, width: number, height: number): boolean {
  const margin = 28;
  const step = 14;
  let dx = 0;
  let dy = 0;
  if (localX < margin) dx = step;
  else if (localX > width - margin) dx = -step;
  if (localY < margin) dy = step;
  else if (localY > height - margin) dy = -step;
  if (dx === 0 && dy === 0) return false;
  panBy(dx, dy);
  markPaperDirty();
  return true;
}

export function releasePortDrag(
  fromId: string,
  fromSide: PortSide | null,
  wx: number,
  wy: number,
  coarse: boolean,
): void {
  const route = routePortDrag(fromId, fromSide, wx, wy, coarse);
  setPortPreview(null);
  if (route.toId) {
    linkShapes(fromId, route.toId, fromSide, route.toSide);
    return;
  }
  openQuickAdd({ x: wx, y: wy, fromId, fromSide });
}

/** Used by tests that want the resolved geometry of a port connector. */
export function linkedGeometry(connector: Connector) {
  return portConnectorGeometry(connector);
}
