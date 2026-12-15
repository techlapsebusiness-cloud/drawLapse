import { useRef, type CSSProperties, type PointerEvent as ReactPointerEvent, type PointerEventHandler, type Ref } from "react";
import type { Tool } from "../../engine/types";
import { MoreIcon, PlayIcon, ToolIcon, ToolsIcon } from "../icons";
import { useUI } from "../store";
import {
  PLAY_RADIUS,
  RING_PETAL,
  RING_RADIUS_FULL,
  fitRing,
  playAngle,
  pointOnRing,
  visibleAngles,
  type Insets,
  type Point,
  type RingFit,
  type Size,
} from "./geometry";
import { RING_SLOT_LABELS, RING_SLOTS, toolAngle, type RingSlot } from "./ringTools";
import { BLOOM_SPRING, SNAP_SPRING, springEasing } from "./springs";
import styles from "./radial.module.css";

const bloom = springEasing(BLOOM_SPRING.stiffness, BLOOM_SPRING.damping, BLOOM_SPRING.mass);
const snapEase = springEasing(SNAP_SPRING.stiffness, SNAP_SPRING.damping, SNAP_SPRING.mass);

export type RotateHandlers = {
  onPointerDown: PointerEventHandler<HTMLElement>;
  onPointerMove: PointerEventHandler<HTMLElement>;
  onPointerUp: PointerEventHandler<HTMLElement>;
  onPointerCancel: PointerEventHandler<HTMLElement>;
  consumeClick: () => boolean;
};

export function computeFit(puck: Point, viewport: Size, insets: Insets): RingFit {
  return fitRing(puck, viewport, insets, RING_SLOTS.length, RING_PETAL);
}

export { toolAngle };

export function ToolRing({
  homeOffset,
  fit,
  open,
  closing,
  spinning,
  blooming,
  reduceMotion,
  rotatorRef,
  rotateHandlers,
  onPick,
  onMore,
}: {
  homeOffset: number;
  fit: RingFit;
  open: boolean;
  closing: boolean;
  spinning: boolean;
  blooming: boolean;
  reduceMotion: boolean;
  rotatorRef: Ref<HTMLDivElement>;
  rotateHandlers: RotateHandlers;
  onPick: (slot: RingSlot) => void;
  onMore: () => void;
}) {
  const tool = useUI((s) => s.tool);
  const toolLocked = useUI((s) => s.toolLocked);
  const livePlaying = useUI((s) => s.livePlaying);
  const lockTimer = useRef(0);
  const lockedPick = useRef(false);
  const origin = useRef({ x: 0, y: 0 });
  const shown = open || closing;
  if (!shown) return null;

  const ms = reduceMotion ? 120 : closing ? 140 : bloom.durationMs;
  const ease = reduceMotion ? "ease" : closing ? "ease-in" : bloom.easing;
  const n = RING_SLOTS.length;
  const radius = RING_RADIUS_FULL;
  const playPos = pointOnRing({ x: 0, y: 0 }, PLAY_RADIUS, playAngle(fit));
  const tickDeg = toolAngle(0, homeOffset, 0);
  const tickPos = pointOnRing({ x: 0, y: 0 }, radius + 30, tickDeg);
  const { consumeClick, ...petalRotate } = rotateHandlers;

  return (
    <div className={styles.ring} role="menu" aria-label="Tools">
      <button
        type="button"
        className={styles.play}
        role="menuitem"
        aria-label={livePlaying ? "Pause live diagram" : "Play live diagram"}
        aria-pressed={livePlaying}
        draggable={false}
        style={petalStyle(playPos, 0, open, closing, spinning, blooming, reduceMotion, ms, ease)}
        onClick={() => useUI.getState().setLivePlaying(!livePlaying)}
      >
        <PlayIcon playing={livePlaying} />
      </button>
      <div ref={rotatorRef} className={styles.ringRotator}>
        <span className={styles.tick} style={{ transform: `translate(${tickPos.x}px, ${tickPos.y}px)` }} />
        {RING_SLOTS.map((slot, index) => {
          const deg = toolAngle(index, homeOffset, 0);
          const pos = pointOnRing({ x: 0, y: 0 }, radius, deg);
          const delayIndex = closing ? n - 1 - index : index;
          const hold = (event: ReactPointerEvent<HTMLButtonElement>): void => {
            petalRotate.onPointerDown(event);
            lockedPick.current = false;
            origin.current = { x: event.clientX, y: event.clientY };
            window.clearTimeout(lockTimer.current);
            if (slot === "more") return;
            lockTimer.current = window.setTimeout(() => {
              lockedPick.current = true;
              onPick(slot);
              useUI.getState().lockTool();
            }, 480);
          };
          const slide = (event: ReactPointerEvent<HTMLButtonElement>): void => {
            petalRotate.onPointerMove(event);
            if (Math.hypot(event.clientX - origin.current.x, event.clientY - origin.current.y) > 8) {
              window.clearTimeout(lockTimer.current);
            }
          };
          const release = (event: ReactPointerEvent<HTMLButtonElement>): void => {
            window.clearTimeout(lockTimer.current);
            petalRotate.onPointerUp(event);
          };
          return (
            <button
              key={slot}
              type="button"
              className={styles.petal}
              role="menuitem"
              aria-label={RING_SLOT_LABELS[slot]}
              aria-pressed={slotPressed(slot, tool)}
              draggable={false}
              style={petalStyle(pos, delayIndex, open, closing, spinning, blooming, reduceMotion, ms, ease)}
              onPointerDown={hold}
              onPointerMove={slide}
              onPointerUp={release}
              onPointerCancel={(event) => {
                window.clearTimeout(lockTimer.current);
                petalRotate.onPointerCancel(event);
              }}
              onClick={(event) => {
                if (lockedPick.current || consumeClick()) {
                  lockedPick.current = false;
                  event.preventDefault();
                  return;
                }
                if (slot === "more") onMore();
                else onPick(slot);
              }}
            >
              {slotGlyph(slot)}
              {toolLocked && slotPressed(slot, tool) ? <span className={styles.lockBadge}>LOCK</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Centre distance from the puck: puck radius 28 + 6px gap + half the 44px button. */
const PINNED_PLAY_GAP = 56;

/** Play stays on screen while the ring is closed, beside the puck on the side the ring opens toward. */
export function PinnedPlay({ fit, ringShown }: { fit: RingFit; ringShown: boolean }) {
  const livePlaying = useUI((s) => s.livePlaying);
  if (ringShown) return null;
  const pos = pointOnRing({ x: 0, y: 0 }, PINNED_PLAY_GAP, playAngle(fit));
  const label = livePlaying ? "Pause live diagram" : "Play live diagram";
  return (
    <button
      type="button"
      className={styles.pinnedPlay}
      aria-label={label}
      aria-pressed={livePlaying}
      title={label}
      draggable={false}
      style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}
      onClick={() => useUI.getState().setLivePlaying(!livePlaying)}
    >
      <PlayIcon playing={livePlaying} />
    </button>
  );
}

export { visibleAngles, snapEase };

function petalStyle(
  pos: Point,
  i: number,
  open: boolean,
  closing: boolean,
  spinning: boolean,
  blooming: boolean,
  reduce: boolean,
  ms: number,
  ease: string,
): CSSProperties {
  const delay = reduce || spinning ? 0 : Math.min(i * (closing ? 4 : 6), closing ? 48 : 72);
  const scale = reduce ? 1 : open && !closing ? 1 : closing ? 0.6 : 0.3;
  const opacity = open && !closing ? 1 : 0;
  const tx = open && !closing ? pos.x : 0;
  const ty = open && !closing ? pos.y : 0;
  const motionEase = blooming || closing ? ease : snapEase.easing;
  const motionMs = blooming || closing ? ms : snapEase.durationMs;
  return {
    transform: `translate(${tx}px, ${ty}px) scale(${scale})`,
    opacity,
    transition: spinning
      ? "none"
      : reduce
        ? `opacity ${ms}ms ease ${delay}ms`
        : `transform ${motionMs}ms ${motionEase} ${delay}ms, opacity ${ms}ms ${ease} ${delay}ms`,
  };
}

function slotPressed(slot: RingSlot, tool: Tool): boolean {
  if (slot === "more") return false;
  if (slot === "shapes") return ["rect", "circle", "diamond", "triangle", "cylinder"].includes(tool);
  return tool === slot;
}

function slotGlyph(slot: RingSlot) {
  if (slot === "more") return <MoreIcon />;
  if (slot === "shapes") return <ToolsIcon />;
  return <ToolIcon id={slot} />;
}
