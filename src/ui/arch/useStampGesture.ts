import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import type { StampKind } from "../../engine/types";
import { reduceStampGesture, type StampGesture, type StampGestureEffect } from "./stampGesture";

type Handlers = {
  onTap: (id: StampKind) => void;
  onDragStart?: (id: StampKind, x: number, y: number) => void;
  onDragMove?: (id: StampKind, x: number, y: number) => void;
  onDragEnd?: (id: StampKind, x: number, y: number) => void;
};

function runEffects(
  el: HTMLElement,
  pointerId: number,
  stampId: StampKind,
  effects: readonly StampGestureEffect[],
  handlers: Handlers,
): void {
  for (const effect of effects) {
    if (effect.kind === "capture") {
      try {
        el.setPointerCapture(pointerId);
      } catch {
        /* the pointer may already be gone */
      }
    } else if (effect.kind === "release") {
      try {
        if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
      } catch {
        /* ignore */
      }
    } else if (effect.kind === "tap") {
      handlers.onTap(stampId);
    } else if (effect.kind === "drag-start") {
      handlers.onDragStart?.(stampId, effect.x, effect.y);
    } else if (effect.kind === "drag-move") {
      handlers.onDragMove?.(stampId, effect.x, effect.y);
    } else if (effect.kind === "drag-end") {
      handlers.onDragEnd?.(stampId, effect.x, effect.y);
    }
  }
}

export function useStampGesture(handlers: Handlers) {
  const state = useRef<StampGesture | null>(null);
  const stampId = useRef<StampKind | null>(null);
  const fromPointer = useRef(false);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const apply = (el: HTMLElement, pointerId: number, effects: readonly StampGestureEffect[]): void => {
    const id = stampId.current;
    if (!id) return;
    runEffects(el, pointerId, id, effects, handlersRef.current);
  };

  const down = (id: StampKind) => (event: ReactPointerEvent<HTMLButtonElement>): void => {
    if (event.button !== 0) return;
    const next = reduceStampGesture(state.current, {
      type: "down",
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      t: event.timeStamp,
    });
    if (next.effects.some((effect) => effect.kind === "capture")) {
      fromPointer.current = true;
      stampId.current = id;
    }
    state.current = next.state;
    apply(event.currentTarget, event.pointerId, next.effects);
  };

  const move = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    const next = reduceStampGesture(state.current, {
      type: "move",
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      t: event.timeStamp,
      coarse: event.pointerType === "touch",
    });
    state.current = next.state;
    apply(event.currentTarget, event.pointerId, next.effects);
  };

  const up = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    const next = reduceStampGesture(state.current, {
      type: "up",
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    });
    state.current = next.state;
    apply(event.currentTarget, event.pointerId, next.effects);
    if (!state.current) stampId.current = null;
  };

  const consumePointerClick = (): boolean => {
    if (!fromPointer.current) return false;
    fromPointer.current = false;
    return true;
  };

  return { down, move, up, consumePointerClick };
}
