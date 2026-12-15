import { useEffect, useState } from "react";

type Counts = {
  pointerdown: number;
  pointermove: number;
  pointercancel: number;
  pointerup: number;
  captured: boolean;
  dx: number;
  dy: number;
  transition: string;
  touchAction: string;
  hostTransition: string;
};

const EMPTY: Counts = {
  pointerdown: 0,
  pointermove: 0,
  pointercancel: 0,
  pointerup: 0,
  captured: false,
  dx: 0,
  dy: 0,
  transition: "",
  touchAction: "",
  hostTransition: "",
};

export function radialDebugEnabled(): boolean {
  if (import.meta.env.PROD) return false;
  try {
    return localStorage.getItem("ic-debug") === "1";
  } catch {
    return false;
  }
}

export function RadialDebug({ puck }: { puck: HTMLElement | null }) {
  const [counts, setCounts] = useState<Counts>(EMPTY);

  useEffect(() => {
    if (!puck) return;
    const origin = { x: 0, y: 0 };
    const next: Counts = { ...EMPTY };
    const cs = getComputedStyle(puck);
    next.transition = cs.transitionProperty;
    next.touchAction = cs.touchAction;
    const host = puck.closest("[data-ic-radial], [data-radial-host]");
    if (host instanceof HTMLElement) next.hostTransition = getComputedStyle(host).transitionProperty;
    const paint = (): void => setCounts({ ...next });
    paint();

    const down = (event: PointerEvent): void => {
      next.pointerdown += 1;
      next.captured = puck.hasPointerCapture(event.pointerId);
      origin.x = event.clientX;
      origin.y = event.clientY;
      next.dx = 0;
      next.dy = 0;
      paint();
    };
    const move = (event: PointerEvent): void => {
      next.pointermove += 1;
      next.captured = puck.hasPointerCapture(event.pointerId);
      next.dx = event.clientX - origin.x;
      next.dy = event.clientY - origin.y;
      paint();
    };
    const cancel = (event: PointerEvent): void => {
      next.pointercancel += 1;
      next.captured = puck.hasPointerCapture(event.pointerId);
      paint();
    };
    const up = (event: PointerEvent): void => {
      next.pointerup += 1;
      next.captured = puck.hasPointerCapture(event.pointerId);
      paint();
    };
    puck.addEventListener("pointerdown", down);
    puck.addEventListener("pointermove", move);
    puck.addEventListener("pointercancel", cancel);
    puck.addEventListener("pointerup", up);
    return () => {
      puck.removeEventListener("pointerdown", down);
      puck.removeEventListener("pointermove", move);
      puck.removeEventListener("pointercancel", cancel);
      puck.removeEventListener("pointerup", up);
    };
  }, [puck]);

  return (
    <div
      data-ic-radial-debug=""
      style={{
        position: "fixed",
        top: 8,
        left: 8,
        zIndex: 80,
        padding: "8px 10px",
        background: "rgba(26,25,22,0.92)",
        color: "#f0ece4",
        font: "11px/1.45 ui-monospace, monospace",
        border: "1px solid #3d3b36",
        borderRadius: 8,
        pointerEvents: "none",
        whiteSpace: "pre",
      }}
    >
      {`pointerdown   : ${counts.pointerdown}
pointermove   : ${counts.pointermove}
pointercancel : ${counts.pointercancel}
pointerup     : ${counts.pointerup}
captured      : ${counts.captured}
dx, dy        : ${counts.dx.toFixed(1)}, ${counts.dy.toFixed(1)}
transition    : ${counts.transition}
touch-action  : ${counts.touchAction}
host-trans    : ${counts.hostTransition}`}
    </div>
  );
}
