export const TAP_SLOP = 8;

export type Point = { x: number; y: number };

export type DragSession = {
  id: number | null;
  dragging: boolean;
  startPx: number;
  startPy: number;
  originX: number;
  originY: number;
  x: number;
  y: number;
};

export function createDragSession(pos: Point): DragSession {
  return {
    id: null,
    dragging: false,
    startPx: 0,
    startPy: 0,
    originX: pos.x,
    originY: pos.y,
    x: pos.x,
    y: pos.y,
  };
}

export function beginDrag(
  session: DragSession,
  pointerId: number,
  clientX: number,
  clientY: number,
  pos: Point,
): boolean {
  if (session.id !== null) return false;
  session.id = pointerId;
  session.dragging = false;
  session.startPx = clientX;
  session.startPy = clientY;
  session.originX = pos.x;
  session.originY = pos.y;
  session.x = pos.x;
  session.y = pos.y;
  return true;
}

export function moveDrag(
  session: DragSession,
  pointerId: number,
  clientX: number,
  clientY: number,
  slop = TAP_SLOP,
): Point | null {
  if (pointerId !== session.id) return null;
  const dx = clientX - session.startPx;
  const dy = clientY - session.startPy;
  if (!session.dragging && Math.hypot(dx, dy) < slop) return null;
  session.dragging = true;
  session.x = session.originX + dx;
  session.y = session.originY + dy;
  return { x: session.x, y: session.y };
}

export function endDrag(
  session: DragSession,
  pointerId: number,
): { wasDrag: boolean; x: number; y: number } | null {
  if (pointerId !== session.id) return null;
  const wasDrag = session.dragging;
  const x = session.x;
  const y = session.y;
  session.id = null;
  session.dragging = false;
  return { wasDrag, x, y };
}

export type RotateSession = {
  id: number | null;
  last: number;
  rotation: number;
  cx: number;
  cy: number;
  rotating: boolean;
  startPx: number;
  startPy: number;
  samples: { t: number; deg: number }[];
};

export function createRotateSession(): RotateSession {
  return {
    id: null,
    last: 0,
    rotation: 0,
    cx: 0,
    cy: 0,
    rotating: false,
    startPx: 0,
    startPy: 0,
    samples: [],
  };
}

export function clockDeg(clientX: number, clientY: number, cx: number, cy: number): number {
  return ((Math.atan2(clientX - cx, -(clientY - cy)) * 180) / Math.PI + 360) % 360;
}

export function unwrapDelta(angle: number, last: number): number {
  let delta = angle - last;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return delta;
}

export function beginRotate(
  session: RotateSession,
  pointerId: number,
  clientX: number,
  clientY: number,
  center: Point,
  rotation: number,
): boolean {
  if (session.id !== null) return false;
  session.id = pointerId;
  session.cx = center.x;
  session.cy = center.y;
  session.rotation = rotation;
  session.rotating = false;
  session.startPx = clientX;
  session.startPy = clientY;
  session.last = clockDeg(clientX, clientY, center.x, center.y);
  session.samples = [{ t: performance.now(), deg: session.last }];
  return true;
}

export function moveRotate(
  session: RotateSession,
  pointerId: number,
  clientX: number,
  clientY: number,
  slop = TAP_SLOP,
): number | null {
  if (pointerId !== session.id) return null;
  if (!session.rotating) {
    const dx = clientX - session.startPx;
    const dy = clientY - session.startPy;
    if (Math.hypot(dx, dy) < slop) return null;
    session.rotating = true;
  }
  const deg = clockDeg(clientX, clientY, session.cx, session.cy);
  session.rotation += unwrapDelta(deg, session.last);
  session.last = deg;
  session.samples.push({ t: performance.now(), deg });
  if (session.samples.length > 5) session.samples.shift();
  return session.rotation;
}

export function endRotate(
  session: RotateSession,
  pointerId: number,
): { rotation: number; omega: number; wasRotate: boolean } | null {
  if (pointerId !== session.id) return null;
  let omega = 0;
  if (session.rotating && session.samples.length >= 2) {
    const a = session.samples[0]!;
    const b = session.samples[session.samples.length - 1]!;
    const dt = Math.max(1, b.t - a.t);
    omega = (unwrapDelta(b.deg, a.deg) / dt) * 16.6;
  }
  const rotation = session.rotation;
  const wasRotate = session.rotating;
  session.id = null;
  session.rotating = false;
  session.samples = [];
  return { rotation, omega, wasRotate };
}

export function disableTransition(el: HTMLElement): void {
  el.style.transition = "none";
  void el.offsetHeight;
}

export function restoreTransition(el: HTMLElement): void {
  el.style.transition = "";
}
