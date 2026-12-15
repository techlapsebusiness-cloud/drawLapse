import { useEffect, useRef, useSyncExternalStore, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { toScreen, toWorld } from "../../engine/camera";
import {
  clearQuickAdd,
  currentQuickAdd,
  getConnectEpoch,
  hoverShapeId,
  placeConnectedStamp,
  releasePortDrag,
  setPortDragging,
  setPortPreview,
  showPortDrag,
  subscribeConnect,
  panIfAtEdge,
} from "../../engine/connect";
import { ARCH_REGISTRY } from "../../engine/stamps";
import { contentCenter, isBindableShape } from "../../engine/recognize";
import { PORT_SIDES, portHitPx, portVisualPx, portsSuppressed, resolvePort, worldOutward, type PortSide } from "../../engine/ports";
import { getCameraEpoch, getSelectionEpoch, getShapeById, scene, subscribeCamera, subscribeSelection } from "../../engine/scene";
import type { Shape, StampKind } from "../../engine/types";
import { readRecent, recentEpoch, subscribeRecent } from "../arch/recent";
import { ArchGlyph } from "../chrome/ArchGlyph";
import { useUI } from "../store";
import styles from "./ports.module.css";

/** Screen px between a node edge and its port dot, clear of the edge resize handle. */
const PORT_OFFSET_PX = 14;

export function portVars(coarse: boolean): CSSProperties {
  return {
    "--port-dot": `${portVisualPx(coarse)}px`,
    "--port-hit": `${portHitPx(coarse)}px`,
  } as CSSProperties;
}

function useFlag(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

function selectedBindable(): Shape | undefined {
  const ids = scene.selectedIds;
  if (ids.length !== 1) return undefined;
  const shape = getShapeById(ids[0] ?? "");
  return shape && isBindableShape(shape) ? shape : undefined;
}

export function PortsOverlay() {
  useSyncExternalStore(subscribeConnect, getConnectEpoch, getConnectEpoch);
  useSyncExternalStore(subscribeCamera, getCameraEpoch, getCameraEpoch);
  useSyncExternalStore(subscribeSelection, getSelectionEpoch, getSelectionEpoch);
  useSyncExternalStore(subscribeRecent, recentEpoch, recentEpoch);
  const coarse = useFlag("(any-pointer: coarse)");
  const color = useUI((s) => s.color);
  const quick = currentQuickAdd();
  const drag = useRef<{ fromId: string; fromSide: PortSide | null; pointerId: number } | null>(null);
  const lastLocal = useRef({ x: 0, y: 0 });
  const panTimer = useRef(0);

  const stopPan = (): void => {
    window.clearInterval(panTimer.current);
    panTimer.current = 0;
  };

  useEffect(() => () => stopPan(), []);

  useEffect(() => {
    if (!quick) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") clearQuickAdd();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [quick]);

  const scale = scene.camera.scale;
  const suppressed = portsSuppressed(scale);
  const shape = suppressed || coarse ? selectedBindable() : hoverShapeId() ? getShapeById(hoverShapeId() ?? "") : undefined;
  const host = shape && isBindableShape(shape) ? shape : undefined;

  const localOf = (event: ReactPointerEvent): { x: number; y: number } => {
    const view = event.currentTarget.ownerDocument.querySelector<HTMLElement>("[data-ic-viewport]");
    const rect = view?.getBoundingClientRect();
    if (!rect) return { x: event.clientX, y: event.clientY };
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const updateDrag = (localX: number, localY: number): void => {
    const active = drag.current;
    const view = document.querySelector<HTMLElement>("[data-ic-viewport]");
    if (!active || !view) return;
    lastLocal.current = { x: localX, y: localY };
    const world = toWorld(localX, localY);
    showPortDrag(active.fromId, active.fromSide, world.x, world.y, coarse);
    const panned = panIfAtEdge(localX, localY, view.clientWidth, view.clientHeight);
    if (panned && !panTimer.current) {
      panTimer.current = window.setInterval(() => {
        const still = drag.current;
        const box = document.querySelector<HTMLElement>("[data-ic-viewport]");
        if (!still || !box) {
          stopPan();
          return;
        }
        const point = lastLocal.current;
        const again = panIfAtEdge(point.x, point.y, box.clientWidth, box.clientHeight);
        if (!again) stopPan();
        else {
          const next = toWorld(point.x, point.y);
          showPortDrag(still.fromId, still.fromSide, next.x, next.y, coarse);
        }
      }, 32);
    }
    if (!panned) stopPan();
  };

  const begin = (event: ReactPointerEvent, fromId: string, fromSide: PortSide | null): void => {
    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { fromId, fromSide, pointerId: event.pointerId };
    setPortDragging(true);
    const local = localOf(event);
    updateDrag(local.x, local.y);
  };

  const move = (event: ReactPointerEvent): void => {
    if (!drag.current || drag.current.pointerId !== event.pointerId) return;
    const local = localOf(event);
    updateDrag(local.x, local.y);
  };

  const end = (event: ReactPointerEvent): void => {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    drag.current = null;
    setPortDragging(false);
    stopPan();
    const local = localOf(event);
    const world = toWorld(local.x, local.y);
    releasePortDrag(active.fromId, active.fromSide, world.x, world.y, coarse);
  };

  const cancel = (): void => {
    drag.current = null;
    setPortDragging(false);
    stopPan();
    setPortPreview(null);
  };

  const recent = readRecent().slice(0, 3);
  const rest = ARCH_REGISTRY.filter((stamp) => !recent.includes(stamp.id));
  const quickScreen = quick ? toScreen(quick.x, quick.y) : null;

  const portButtons = host && !quick && !suppressed
    ? PORT_SIDES.map((side) => {
        const point = resolvePort(host, side, contentCenter(host)).point;
        const edge = toScreen(point.x, point.y);
        const out = worldOutward(host, side);
        const screen = { x: edge.x + out.x * PORT_OFFSET_PX, y: edge.y + out.y * PORT_OFFSET_PX };
        return (
          <button
            key={side}
            type="button"
            data-ic-overlay=""
            className={styles.port}
            style={{ left: screen.x, top: screen.y }}
            aria-label={`${side} port`}
            onPointerDown={(event) => begin(event, host.id, side)}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={cancel}
          >
            <i />
          </button>
        );
      })
    : null;

  const one = host && !quick && suppressed ? (() => {
    const point = resolvePort(host, "n", { x: 0, y: -1 }).point;
    const edge = toScreen(point.x, point.y);
    const screen = { x: edge.x, y: edge.y - PORT_OFFSET_PX };
    return (
      <button
        type="button"
        data-ic-overlay=""
        className={styles.connectOne}
        style={{ left: screen.x, top: screen.y }}
        aria-label="Connect"
        onPointerDown={(event) => begin(event, host.id, null)}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={cancel}
      >
        <i />
      </button>
    );
  })() : null;

  return (
    <div className={styles.layer} style={portVars(coarse)}>
      {portButtons}
      {one}
      {quick && quickScreen ? (
        <div className={styles.catch} data-ic-overlay="" onPointerDown={() => clearQuickAdd()}>
          <div
            data-ic-overlay=""
            className={styles.quick}
            style={{ left: quickScreen.x + 12, top: quickScreen.y + 12 }}
            role="dialog"
            aria-label="Add component"
            onPointerDown={(event) => event.stopPropagation()}
          >
            {recent.length > 0 ? (
              <>
                <h3>Recent</h3>
                <div className={styles.recent}>
                  {recent.map((id) => (
                    <Tile
                      key={id}
                      id={id}
                      color={color}
                      name={ARCH_REGISTRY.find((stamp) => stamp.id === id)?.name ?? id}
                      onPick={() => placeConnectedStamp(id, quick.x, quick.y, quick.fromId, quick.fromSide)}
                    />
                  ))}
                </div>
              </>
            ) : null}
            <h3>Components</h3>
            <div className={styles.grid}>
              {rest.map((stamp) => (
                <Tile
                  key={stamp.id}
                  id={stamp.id}
                  color={color}
                  name={stamp.name}
                  onPick={() => placeConnectedStamp(stamp.id, quick.x, quick.y, quick.fromId, quick.fromSide)}
                />
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Tile({
  id,
  name,
  color,
  onPick,
}: {
  id: StampKind;
  name: string;
  color: string;
  onPick: () => void;
}) {
  return (
    <button type="button" className={styles.tile} aria-label={name} onClick={onPick}>
      <ArchGlyph kind={id} color={color} size={22} />
      {name}
    </button>
  );
}
