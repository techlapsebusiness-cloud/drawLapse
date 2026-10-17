import { useRef, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import {
  beginDrag,
  createDragSession,
  disableTransition,
  endDrag,
  moveDrag,
  restoreTransition,
  type Point,
} from "./gestures";

export function usePuckDrag(
  el: RefObject<HTMLElement | null>,
  getPos: () => Point,
  onCommit: (p: Point) => void,
  onTap: () => void,
) {
  const session = useRef(createDragSession(getPos()));
  const raf = useRef(0);
  const ignoreClick = useRef(false);

  const write = (p: Point): void => {
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      const node = el.current;
      if (!node) return;
      node.style.left = `${p.x}px`;
      node.style.top = `${p.y}px`;
    });
  };

  const down = (event: ReactPointerEvent<HTMLElement>): void => {
    if (!beginDrag(session.current, event.pointerId, event.clientX, event.clientY, getPos())) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    if (el.current) disableTransition(el.current);
  };

  const move = (event: ReactPointerEvent<HTMLElement>): void => {
    const next = moveDrag(session.current, event.pointerId, event.clientX, event.clientY);
    if (!next) return;
    write(next);
  };

  const end = (event: ReactPointerEvent<HTMLElement>): void => {
    const result = endDrag(session.current, event.pointerId);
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
    if (el.current) {
      restoreTransition(el.current);
      if (result.wasDrag) {
        el.current.style.left = `${result.x}px`;
        el.current.style.top = `${result.y}px`;
      }
    }
    ignoreClick.current = true;
    if (result.wasDrag) onCommit(result);
    else onTap();
  };

  const click = (): void => {
    if (ignoreClick.current) {
      ignoreClick.current = false;
      return;
    }
    if (session.current.id !== null) return;
    onTap();
  };

  return {
    onPointerDown: down,
    onPointerMove: move,
    onPointerUp: end,
    onPointerCancel: end,
    onClick: click,
  };
}
