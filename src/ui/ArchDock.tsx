import { useEffect, useRef, useState } from "react";
import { drawArchIcon } from "../engine/archIcons";
import { toWorld } from "../engine/camera";
import { placeArchStamp } from "../engine/input";
import { applyStyleToSelection } from "../engine/selection";
import { ARCH_STAMP_GROUPS, isStampKind } from "../engine/stamps";
import type { StampKind } from "../engine/types";
import { reducedMotion, useChromeLayout } from "./chromeLayout";
import { useUI } from "./store";
import styles from "./Toolbar.module.css";

const INFLUENCE = 76;
const MAX_SCALE = 1.35;
const PAN_SLOP = 8;

function ArchStampIcon({ kind, color, size }: { kind: StampKind; color: string; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(size * dpr);
    canvas.height = Math.floor(size * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.7;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const tint = color.startsWith("#") ? `${color}24` : color;
    drawArchIcon(ctx, kind, size / 2, size / 2 + 1, size * 0.36, tint);
  }, [kind, color, size]);
  return <canvas ref={ref} className={styles.archGlyph} width={size} height={size} aria-hidden="true" />;
}

function dockScale(distance: number): number {
  const t = Math.max(0, 1 - Math.abs(distance) / INFLUENCE);
  return 1 + (MAX_SCALE - 1) * t * t;
}

function canMagnify(): boolean {
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches && !reducedMotion();
}

function resetDockScales(el: HTMLDivElement | null): void {
  if (!el) return;
  for (const node of el.querySelectorAll<HTMLElement>("[data-arch-id]")) {
    node.style.setProperty("--dock-scale", "1");
    node.style.zIndex = "";
  }
}

export function ArchDock() {
  const layout = useChromeLayout();
  const color = useUI((s) => s.color);
  const stamp = useUI((s) => s.stamp);
  const tool = useUI((s) => s.tool);
  const setStamp = useUI((s) => s.setStamp);
  const setTool = useUI((s) => s.setTool);
  const trackRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ id: string; label: string; x: number } | null>(null);
  const [panning, setPanning] = useState(false);
  const [lift, setLift] = useState<{ kind: StampKind; x: number; y: number } | null>(null);
  const magnifyRef = useRef(false);
  const skipClickRef = useRef(false);
  const panRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    left: number;
    axis: null | "x" | "lift";
    kind: StampKind | null;
  } | null>(null);

  useEffect(() => {
    magnifyRef.current = canMagnify();
    const hoverMq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = (): void => {
      magnifyRef.current = canMagnify();
      if (!magnifyRef.current) resetDockScales(trackRef.current);
    };
    hoverMq.addEventListener("change", sync);
    motion.addEventListener("change", sync);
    return () => {
      hoverMq.removeEventListener("change", sync);
      motion.removeEventListener("change", sync);
    };
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent): void => {
      if (el.scrollWidth <= el.clientWidth) return;
      event.preventDefault();
      el.scrollLeft += event.deltaY + event.deltaX;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const applyScales = (clientX: number): void => {
    const el = trackRef.current;
    const dock = dockRef.current;
    if (!el) return;
    let nearest: { id: string; label: string; dist: number; x: number } | null = null;
    const dockLeft = dock?.getBoundingClientRect().left ?? 0;
    const dockWidth = dock?.offsetWidth ?? 0;
    for (const node of el.querySelectorAll<HTMLElement>("[data-arch-id]")) {
      const rect = node.getBoundingClientRect();
      const dist = clientX - (rect.left + rect.width / 2);
      const scale = dockScale(dist);
      node.style.setProperty("--dock-scale", String(scale));
      node.style.zIndex = String(Math.round((scale - 1) * 40));
      const abs = Math.abs(dist);
      if (!nearest || abs < nearest.dist) {
        nearest = {
          id: node.dataset.archId ?? "",
          label: node.getAttribute("aria-label") ?? "",
          dist: abs,
          x: rect.left + rect.width / 2 - dockLeft,
        };
      }
    }
    const next =
      nearest && nearest.dist < INFLUENCE
        ? {
            id: nearest.id,
            label: nearest.label,
            x: Math.min(Math.max(48, nearest.x), Math.max(48, dockWidth - 48)),
          }
        : null;
    setHover((current) => {
      if (!next) return current ? null : current;
      if (current && current.id === next.id && Math.abs(current.x - next.x) < 0.5) return current;
      return next;
    });
  };

  const dropStamp = (kind: StampKind, clientX: number, clientY: number): void => {
    const hit = document.elementFromPoint(clientX, clientY);
    if (hit && dockRef.current?.contains(hit)) return;
    const view = document.querySelector("[data-ic-viewport]");
    if (!(view instanceof HTMLElement)) return;
    if (hit && !view.contains(hit) && hit !== view) return;
    const rect = view.getBoundingClientRect();
    const world = toWorld(clientX - rect.left, clientY - rect.top);
    placeArchStamp(kind, world.x, world.y);
  };

  const endGesture = (event: { pointerId: number; clientX: number; clientY: number }): void => {
    const pan = panRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    if (pan.axis === "x" || pan.axis === "lift") skipClickRef.current = true;
    if (pan.axis === "lift" && pan.kind) dropStamp(pan.kind, event.clientX, event.clientY);
    panRef.current = null;
    setPanning(false);
    setLift(null);
  };

  const pick = (id: StampKind): void => {
    if (skipClickRef.current) {
      skipClickRef.current = false;
      return;
    }
    setStamp(id);
    setTool("stamp");
    applyStyleToSelection({ stamp: id });
  };

  return (
    <>
      <div ref={dockRef} className={styles.archDock} role="toolbar" aria-label="Architecture components">
        <div className={styles.archDockCaption} aria-hidden={hover ? "false" : "true"}>
          {hover ? (
            <span className={styles.archDockName} style={{ left: hover.x }}>
              {hover.label}
            </span>
          ) : null}
        </div>
        <div
          ref={trackRef}
          className={styles.archDockTrack}
          data-panning={panning ? "true" : "false"}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            const el = trackRef.current;
            if (!el) return;
            const tile = event.target instanceof Element ? event.target.closest("[data-arch-id]") : null;
            const raw = tile?.getAttribute("data-arch-id") ?? undefined;
            skipClickRef.current = false;
            panRef.current = {
              pointerId: event.pointerId,
              x: event.clientX,
              y: event.clientY,
              left: el.scrollLeft,
              axis: null,
              kind: isStampKind(raw) ? raw : null,
            };
          }}
          onPointerMove={(event) => {
            const pan = panRef.current;
            const el = trackRef.current;
            if (pan && el && event.pointerId === pan.pointerId) {
              const dx = event.clientX - pan.x;
              const dy = event.clientY - pan.y;
              if (pan.axis === null) {
                if (Math.hypot(dx, dy) < PAN_SLOP) {
                  if (magnifyRef.current && event.pointerType === "mouse") applyScales(event.clientX);
                  return;
                }
                if (Math.abs(dx) >= Math.abs(dy)) {
                  pan.axis = "x";
                  skipClickRef.current = true;
                  setPanning(true);
                  resetDockScales(el);
                  setHover(null);
                } else if (pan.kind) {
                  pan.axis = "lift";
                  skipClickRef.current = true;
                  resetDockScales(el);
                  setHover(null);
                  setLift({ kind: pan.kind, x: event.clientX, y: event.clientY });
                } else {
                  panRef.current = null;
                  return;
                }
                try {
                  el.setPointerCapture(event.pointerId);
                } catch {
                  /* capture is optional */
                }
              }
              if (pan.axis === "x") {
                event.preventDefault();
                el.scrollLeft = pan.left - dx;
                return;
              }
              if (pan.axis === "lift" && pan.kind) {
                event.preventDefault();
                setLift({ kind: pan.kind, x: event.clientX, y: event.clientY });
                return;
              }
            }
            if (magnifyRef.current && event.pointerType === "mouse") applyScales(event.clientX);
          }}
          onPointerUp={endGesture}
          onPointerCancel={endGesture}
          onPointerLeave={() => {
            if (panRef.current) return;
            resetDockScales(trackRef.current);
            setHover(null);
          }}
        >
          {ARCH_STAMP_GROUPS.map((group, groupIndex) => (
            <div key={group.id} className={styles.archDockGroup} role="group" aria-label={group.label}>
              {groupIndex > 0 ? (
                <span className={styles.archDockPipe} aria-hidden="true">
                  |
                </span>
              ) : null}
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={styles.archDockTile}
                  data-arch-id={item.id}
                  draggable={false}
                  aria-pressed={tool === "stamp" && stamp === item.id}
                  aria-label={item.label}
                  title={`${item.label} — drag onto canvas`}
                  onClick={() => pick(item.id)}
                >
                  <ArchStampIcon kind={item.id} color={color} size={layout.anyPointerCoarse ? 36 : 32} />
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
      {lift ? (
        <div className={styles.archDockGhost} style={{ left: lift.x, top: lift.y }}>
          <ArchStampIcon kind={lift.kind} color={color} size={36} />
        </div>
      ) : null}
    </>
  );
}
