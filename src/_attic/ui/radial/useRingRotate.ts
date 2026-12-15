import { useRef, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import {
  beginRotate,
  createRotateSession,
  disableTransition,
  endRotate,
  moveRotate,
  restoreTransition,
  type Point,
} from "./gestures";

export function useRingRotate(
  wrap: RefObject<HTMLElement | null>,
  rotator: RefObject<HTMLElement | null>,
  getRotation: () => number,
  onBegan: () => void,
  onLive: (deg: number) => void,
  onCommit: (rotation: number, omega: number) => void,
) {
  const session = useRef(createRotateSession());
  const raf = useRef(0);
  const ignoreClick = useRef(false);

  const centerOf = (): Point => {
    const node = wrap.current;
    if (!node) return { x: 0, y: 0 };
    const r = node.getBoundingClientRect();
    return { x: r.left, y: r.top };
  };

  const write = (deg: number): void => {
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      if (rotator.current) rotator.current.style.transform = `rotate(${deg}deg)`;
      onLive(deg);
    });
  };

  const down = (event: ReactPointerEvent<HTMLElement>): void => {
    if (!beginRotate(session.current, event.pointerId, event.clientX, event.clientY, centerOf(), getRotation())) {
      return;
    }
    ignoreClick.current = false;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    if (rotator.current) disableTransition(rotator.current);
  };

  const move = (event: ReactPointerEvent<HTMLElement>): void => {
    const wasRotating = session.current.rotating;
    const next = moveRotate(session.current, event.pointerId, event.clientX, event.clientY);
    if (next === null) return;
    if (!wasRotating) onBegan();
    write(next);
  };

  const end = (event: ReactPointerEvent<HTMLElement>): void => {
    const result = endRotate(session.current, event.pointerId);
    if (!result) return;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* already released */
    }
    if (raf.current) {
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    }
    if (rotator.current) {
      if (result.wasRotate) rotator.current.style.transform = `rotate(${result.rotation}deg)`;
      restoreTransition(rotator.current);
    }
    if (result.wasRotate) {
      ignoreClick.current = true;
      onCommit(result.rotation, result.omega);
    }
  };

  const consumeClick = (): boolean => {
    if (!ignoreClick.current) return false;
    ignoreClick.current = false;
    return true;
  };

  return {
    onPointerDown: down,
    onPointerMove: move,
    onPointerUp: end,
    onPointerCancel: end,
    consumeClick,
  };
}
