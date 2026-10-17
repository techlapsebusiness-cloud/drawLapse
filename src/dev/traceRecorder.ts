import { useUI } from "../ui/store";
import { TRACE_VIEW_H, TRACE_VIEW_W, type TraceEvent } from "../learn/demos/traceTypes";

const MIN_DT = 16;
const MIN_DIST = 2;

type Session = {
  startedAt: number;
  events: TraceEvent[];
  lastMoveT: number;
  lastX: number;
  lastY: number;
};

let session: Session | null = null;
let badge: HTMLElement | null = null;
let sessionUnsub: (() => void) | null = null;

export function bindTraceRecorder(): () => void {
  const onKey = (event: KeyboardEvent): void => {
    if (!(event.altKey && event.shiftKey && event.code === "KeyR")) return;
    if (event.repeat) return;
    event.preventDefault();
    if (session) stop();
    else start();
  };
  window.addEventListener("keydown", onKey);
  return () => {
    window.removeEventListener("keydown", onKey);
    if (session) stop();
    hideBadge();
  };
}

function start(): void {
  session = {
    startedAt: performance.now(),
    events: [{ t: 0, type: "tool", value: useUI.getState().tool }],
    lastMoveT: -999,
    lastX: -999,
    lastY: -999,
  };
  showBadge();
  sessionUnsub = useUI.subscribe((state, prev) => {
    if (!session) return;
    const t = now();
    if (state.tool !== prev.tool) push({ t, type: "tool", value: state.tool });
    if (state.nibSize !== prev.nibSize) push({ t, type: "option", key: "width", value: state.nibSize });
    if (state.smoothness !== prev.smoothness) {
      push({ t, type: "option", key: "smoothness", value: state.smoothness });
    }
    if (state.lineStyle !== prev.lineStyle) {
      push({ t, type: "option", key: "lineStyle", value: state.lineStyle });
    }
    if (state.color !== prev.color) push({ t, type: "option", key: "color", value: state.color });
    if (state.fill !== prev.fill) push({ t, type: "option", key: "fill", value: state.fill });
    if (state.connectorRoute !== prev.connectorRoute) {
      push({ t, type: "option", key: "route", value: state.connectorRoute });
    }
    if (state.connectorDashed !== prev.connectorDashed) {
      push({ t, type: "option", key: "dashed", value: state.connectorDashed });
    }
    if (state.connectorEnds !== prev.connectorEnds) {
      push({ t, type: "option", key: "heads", value: state.connectorEnds });
    }
    if (state.stamp !== prev.stamp) push({ t, type: "option", key: "stamp", value: state.stamp });
    if (state.drawMode !== prev.drawMode) push({ t, type: "option", key: "mode", value: state.drawMode });
  });
  window.addEventListener("pointerdown", onPointer, true);
  window.addEventListener("pointermove", onPointer, true);
  window.addEventListener("pointerup", onPointer, true);
  window.addEventListener("wheel", onWheel, { capture: true, passive: true });
}

function stop(): void {
  if (!session) return;
  const duration = Math.max(quantize(now()), session.events.at(-1)?.t ?? 0);
  push({ t: duration, type: "reset" });
  const doc = {
    v: 1 as const,
    duration,
    loopPause: 900,
    viewport: { w: TRACE_VIEW_W, h: TRACE_VIEW_H, scale: 1, x: 0, y: 0 },
    initialScene: null,
    events: session.events,
  };
  const json = `${JSON.stringify(doc)}\n`;
  const blob = new Blob([json], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `trace-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  console.info(`[trace] ${json.length} bytes, ${doc.events.length} events`);
  session = null;
  sessionUnsub?.();
  sessionUnsub = null;
  window.removeEventListener("pointerdown", onPointer, true);
  window.removeEventListener("pointermove", onPointer, true);
  window.removeEventListener("pointerup", onPointer, true);
  window.removeEventListener("wheel", onWheel, true);
  hideBadge();
}

function onPointer(event: PointerEvent): void {
  if (!session) return;
  const point = viewPoint(event.clientX, event.clientY);
  if (!point) return;
  const t = now();
  if (event.type === "pointermove") {
    if (t - session.lastMoveT < MIN_DT) return;
    if (Math.hypot(point.x - session.lastX, point.y - session.lastY) < MIN_DIST) return;
    session.lastMoveT = t;
    session.lastX = point.x;
    session.lastY = point.y;
    if (event.buttons) {
      push(withPressure({ t, type: "pointermove", x: point.x, y: point.y }, event));
    } else {
      push({ t, type: "cursor", x: point.x, y: point.y });
    }
    return;
  }
  if (event.type === "pointerdown") {
    session.lastMoveT = t;
    session.lastX = point.x;
    session.lastY = point.y;
    push(withPressure({ t, type: "pointerdown", x: point.x, y: point.y }, event));
    return;
  }
  push({ t, type: "pointerup" });
}

function onWheel(event: WheelEvent): void {
  if (!session) return;
  const point = viewPoint(event.clientX, event.clientY);
  if (!point) return;
  push({ t: now(), type: "wheel", x: point.x, y: point.y, dy: Math.round(event.deltaY) });
}

function viewPoint(clientX: number, clientY: number): { x: number; y: number } | null {
  const view = document.querySelector<HTMLElement>("[data-ic-viewport]");
  if (!view) return null;
  const rect = view.getBoundingClientRect();
  if (rect.width < 8 || rect.height < 8) return null;
  return {
    x: Math.round(((clientX - rect.left) / rect.width) * TRACE_VIEW_W),
    y: Math.round(((clientY - rect.top) / rect.height) * TRACE_VIEW_H),
  };
}

function withPressure<T extends { t: number; type: "pointerdown" | "pointermove"; x: number; y: number; p?: number }>(
  event: T,
  source: PointerEvent,
): T {
  const p = pressure(source);
  if (p !== 0.5) event.p = p;
  return event;
}

function push(event: TraceEvent): void {
  if (!session) return;
  session.events.push({ ...event, t: quantize(event.t) });
}

function now(): number {
  return session ? performance.now() - session.startedAt : 0;
}

function quantize(t: number): number {
  return Math.round(t / MIN_DT) * MIN_DT;
}

function pressure(event: PointerEvent): number {
  if (event.pointerType !== "pen") return 0.5;
  return Math.round(Math.min(1, Math.max(0.02, event.pressure || 0.5)) * 100) / 100;
}

function showBadge(): void {
  hideBadge();
  badge = document.createElement("div");
  badge.textContent = "REC trace · Alt+Shift+R to stop";
  badge.style.cssText =
    "position:fixed;top:12px;left:12px;z-index:80;padding:6px 10px;border-radius:8px;background:#c0392b;color:#fff;font:600 12px/1 ui-sans-serif,system-ui,sans-serif;pointer-events:none";
  document.body.append(badge);
}

function hideBadge(): void {
  badge?.remove();
  badge = null;
}
