import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { isBindableShape } from "../../engine/recognize";
import { getSelectionEpoch, scene, subscribeSelection } from "../../engine/scene";
import type { Tool } from "../../engine/types";
import type { Chrome } from "../chrome/useChrome";
import { MorePopover } from "../menu/MorePopover";
import { MoreSheet } from "../menu/MoreSheet";
import { useUI } from "../store";
import { OPTION_SPACING_DEG, type Point, type RingFit } from "./geometry";
import { OptionArc } from "./OptionArc";
import { RadialDebug, radialDebugEnabled } from "./__debug";
import { Puck } from "./Puck";
import { RING_SLOTS, type RingSlot } from "./ringTools";
import { BLOOM_SPRING, springEasing } from "./springs";
import { computeFit, PinnedPlay, snapEase, ToolRing } from "./ToolRing";
import { clampPixel, readSafeInsets, useRadial, viewportSize } from "./useRadial";
import { usePuckDrag } from "./usePuckDrag";
import { useRingRotate } from "./useRingRotate";
import styles from "./radial.module.css";

const bloom = springEasing(BLOOM_SPRING.stiffness, BLOOM_SPRING.damping, BLOOM_SPRING.mass);
const NEAR = 140;

function snapRotator(
  node: HTMLElement | null,
  extra: number,
  spacing: number,
  reduce: boolean,
  applySlots: (slots: number) => void,
  live: { current: number },
  timer: { current: number },
  onSettled: () => void,
): void {
  const slots = Math.round(extra / spacing);
  const remainder = extra - slots * spacing;
  if (node) {
    node.style.transition = "none";
    node.style.transform = `rotate(${remainder}deg)`;
    void node.offsetHeight;
  }
  applySlots(slots);
  live.current = remainder;
  requestAnimationFrame(() => {
    const ms = reduce ? 120 : snapEase.durationMs;
    if (node) {
      node.style.transition = reduce
        ? "transform 120ms ease"
        : `transform ${snapEase.durationMs}ms ${snapEase.easing}`;
      node.style.transform = "rotate(0deg)";
    }
    live.current = 0;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(onSettled, ms);
  });
}

function flingRotator(
  extra0: number,
  omega: number,
  reduce: boolean,
  inertia: { current: number },
  write: (deg: number) => void,
  snap: (extra: number) => void,
): void {
  cancelAnimationFrame(inertia.current);
  if (reduce || Math.abs(omega) < 0.6) {
    snap(extra0);
    return;
  }
  let vel = omega;
  let extra = extra0;
  const step = (): void => {
    extra += vel;
    vel *= 0.94;
    write(extra);
    if (Math.abs(vel) < 0.4) {
      snap(extra);
      return;
    }
    inertia.current = requestAnimationFrame(step);
  };
  inertia.current = requestAnimationFrame(step);
}

export function RadialToolbar({ chrome }: { chrome: Chrome }) {
  const { active, frac, setPixel } = useRadial(chrome);
  const tool = useUI((s) => s.tool);
  const lastShape = useUI((s) => s.lastShapeTool);
  const open = useUI((s) => s.radialOpen);
  const setOpen = useUI((s) => s.setRadialOpen);
  const homeOffset = useUI((s) => s.radialHomeOffset);
  const setHomeOffset = useUI((s) => s.setRadialHomeOffset);
  const optionOffset = useUI((s) => s.radialOptionOffset);
  const setOptionOffset = useUI((s) => s.setRadialOptionOffset);
  const moreOpen = useUI((s) => s.moreOpen);
  const setMoreOpen = useUI((s) => s.setMoreOpen);
  const reduce = chrome.reduceMotion;
  const size = typeof window === "undefined" ? { w: 800, h: 800 } : viewportSize();
  const puckPx: Point = { x: frac.x * size.w, y: frac.y * size.h };
  const overlayRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const rotatorRef = useRef<HTMLDivElement>(null);
  const optionRotatorRef = useRef<HTMLDivElement>(null);
  const [puckEl, setPuckEl] = useState<HTMLElement | null>(null);
  const [fit, setFit] = useState<RingFit>(() => computeFit(puckPx, size, readSafeInsets()));
  const [closing, setClosing] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [optionSpinning, setOptionSpinning] = useState(false);
  const [blooming, setBlooming] = useState(false);
  const [faded, setFaded] = useState(false);
  const [entered, setEntered] = useState(false);
  const selectionEpoch = useSyncExternalStore(subscribeSelection, getSelectionEpoch, getSelectionEpoch);
  const inertia = useRef(0);
  const optionInertia = useRef(0);
  const closeTimer = useRef(0);
  const fadeTimer = useRef(0);
  const snapTimer = useRef(0);
  const optionSnapTimer = useRef(0);
  const spinLive = useRef(0);
  const optionSpinLive = useRef(0);
  const draggingRef = useRef(false);
  const homeRef = useRef(homeOffset);
  const optionRef = useRef(optionOffset);
  const puckRef = useRef(puckPx);
  homeRef.current = homeOffset;
  optionRef.current = optionOffset;
  puckRef.current = puckPx;

  const refit = useCallback((px: Point) => {
    setFit(computeFit(px, viewportSize(), readSafeInsets()));
  }, []);

  const closeRing = useCallback((): void => {
    setMoreOpen(false);
    if (!useUI.getState().radialOpen) return;
    setClosing(true);
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(
      () => {
        setOpen(false);
        setClosing(false);
      },
      reduce ? 120 : 140,
    );
  }, [reduce, setMoreOpen, setOpen]);

  useLayoutEffect(() => {
    if (draggingRef.current) return;
    const node = wrapRef.current;
    if (!node) return;
    node.style.left = `${puckPx.x}px`;
    node.style.top = `${puckPx.y}px`;
  }, [puckPx.x, puckPx.y, active]);

  useEffect(() => {
    return () => {
      window.clearTimeout(closeTimer.current);
      window.clearTimeout(fadeTimer.current);
      window.clearTimeout(snapTimer.current);
      window.clearTimeout(optionSnapTimer.current);
      cancelAnimationFrame(inertia.current);
      cancelAnimationFrame(optionInertia.current);
    };
  }, []);

  useEffect(() => {
    setPuckEl(wrapRef.current?.querySelector("[data-ic-puck]") ?? null);
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const id = window.setTimeout(() => setEntered(true), reduce ? 0 : 60);
    return () => window.clearTimeout(id);
  }, [active, reduce]);

  useEffect(() => {
    if (!active) setEntered(false);
  }, [active]);

  useEffect(() => {
    if (open && !closing) {
      setBlooming(true);
      const id = window.setTimeout(() => setBlooming(false), reduce ? 120 : bloom.durationMs + 80);
      return () => window.clearTimeout(id);
    }
    setBlooming(false);
  }, [open, closing, reduce]);

  useEffect(() => {
    refit(puckPx);
  }, [frac.x, frac.y, chrome.width, chrome.height, refit, puckPx.x, puckPx.y]);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        if (useUI.getState().moreOpen) {
          setMoreOpen(false);
          event.preventDefault();
          event.stopImmediatePropagation();
          return;
        }
        if (useUI.getState().radialOpen) {
          closeRing();
          event.preventDefault();
          event.stopImmediatePropagation();
        }
        return;
      }
      if (!useUI.getState().radialOpen) return;
      if (event.key === "PageDown") {
        setHomeOffset(homeRef.current + 1);
        event.preventDefault();
      }
      if (event.key === "PageUp") {
        setHomeOffset(homeRef.current - 1);
        event.preventDefault();
      }
      if (event.key === "Tab" && useUI.getState().radialOpen) {
        const host = overlayRef.current;
        if (!host) return;
        const nodes = [...host.querySelectorAll<HTMLElement>("button")].filter(
          (el) => el.tabIndex !== -1 && el.getAttribute("aria-hidden") !== "true",
        );
        if (nodes.length === 0) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        const activeEl = document.activeElement;
        if (event.shiftKey && activeEl === first) {
          last?.focus();
          event.preventDefault();
        } else if (!event.shiftKey && activeEl === last) {
          first?.focus();
          event.preventDefault();
        }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [active, closeRing, setHomeOffset, setMoreOpen]);

  useEffect(() => {
    if (!active) return;
    const onPointer = (event: PointerEvent): void => {
      if (!(event.target instanceof Node)) return;
      if (overlayRef.current?.contains(event.target)) return;
      if (event.target instanceof Element && event.target.closest("[data-more-trigger], [role='menu']")) return;
      if (useUI.getState().moreOpen) return;
      if (useUI.getState().radialOpen) closeRing();
    };
    window.addEventListener("pointerdown", onPointer);
    return () => window.removeEventListener("pointerdown", onPointer);
  }, [active, closeRing]);

  useEffect(() => {
    if (!active) return;
    const view = document.querySelector<HTMLElement>("[data-ic-viewport]");
    if (!view) return;
    const onDown = (event: PointerEvent): void => {
      if (!(event.target instanceof Node) || !view.contains(event.target)) return;
      if (event.pointerType === "pen" && useUI.getState().radialOpen) closeRing();
    };
    const onMove = (event: PointerEvent): void => {
      if (event.pointerType !== "pen" || event.buttons === 0) return;
      const puck = puckRef.current;
      const near = Math.hypot(event.clientX - puck.x, event.clientY - puck.y) < NEAR;
      if (near) {
        setFaded(true);
        window.clearTimeout(fadeTimer.current);
      }
    };
    const onUp = (event: PointerEvent): void => {
      if (event.pointerType !== "pen") return;
      window.clearTimeout(fadeTimer.current);
      fadeTimer.current = window.setTimeout(() => setFaded(false), 400);
    };
    view.addEventListener("pointerdown", onDown);
    view.addEventListener("pointermove", onMove);
    view.addEventListener("pointerup", onUp);
    return () => {
      view.removeEventListener("pointerdown", onDown);
      view.removeEventListener("pointermove", onMove);
      view.removeEventListener("pointerup", onUp);
      window.clearTimeout(fadeTimer.current);
    };
  }, [active, closeRing]);

  const toggleOpen = (): void => {
    if (open) closeRing();
    else {
      setClosing(false);
      setOpen(true);
    }
  };

  const pickSlot = (slot: RingSlot): void => {
    const ui = useUI.getState();
    if (slot === "more") {
      ui.setMoreOpen(!ui.moreOpen);
      return;
    }
    if (slot === "shapes") {
      const geo: Tool[] = ["rect", "circle", "diamond", "triangle", "cylinder"];
      ui.setTool(geo.includes(lastShape) ? lastShape : "rect");
      return;
    }
    if (slot === "image") {
      ui.requestPickImage();
      return;
    }
    ui.setTool(slot);
  };

  const writeSpin = (deg: number): void => {
    spinLive.current = deg;
    if (rotatorRef.current) rotatorRef.current.style.transform = `rotate(${deg}deg)`;
  };

  const writeOptionSpin = (deg: number): void => {
    optionSpinLive.current = deg;
    if (optionRotatorRef.current) optionRotatorRef.current.style.transform = `rotate(${deg}deg)`;
  };

  const snapSpin = (extra: number): void => {
    snapRotator(
      rotatorRef.current,
      extra,
      360 / RING_SLOTS.length,
      reduce,
      (slots) => setHomeOffset(homeRef.current - slots),
      spinLive,
      snapTimer,
      () => setSpinning(false),
    );
  };

  const snapOptionSpin = (extra: number): void => {
    snapRotator(
      optionRotatorRef.current,
      extra,
      OPTION_SPACING_DEG,
      reduce,
      (slots) => setOptionOffset(optionRef.current + slots * OPTION_SPACING_DEG),
      optionSpinLive,
      optionSnapTimer,
      () => setOptionSpinning(false),
    );
  };

  const onRotateCommit = (rotation: number, omega: number): void => {
    flingRotator(rotation, omega, reduce, inertia, writeSpin, snapSpin);
  };

  const onOptionRotateCommit = (rotation: number, omega: number): void => {
    flingRotator(rotation, omega, reduce, optionInertia, writeOptionSpin, snapOptionSpin);
  };

  const drag = usePuckDrag(
    wrapRef,
    () => puckRef.current,
    (p) => {
      const next = clampPixel(p.x, p.y);
      puckRef.current = next;
      if (wrapRef.current) {
        wrapRef.current.style.left = `${next.x}px`;
        wrapRef.current.style.top = `${next.y}px`;
      }
      setPixel(next.x, next.y);
      if (useUI.getState().radialOpen) refit(next);
    },
    toggleOpen,
  );

  const rotate = useRingRotate(
    wrapRef,
    rotatorRef,
    () => spinLive.current,
    () => setSpinning(true),
    (deg) => {
      spinLive.current = deg;
    },
    onRotateCommit,
  );

  const optionRotate = useRingRotate(
    wrapRef,
    optionRotatorRef,
    () => optionSpinLive.current,
    () => setOptionSpinning(true),
    (deg) => {
      optionSpinLive.current = deg;
    },
    onOptionRotateCommit,
  );

  const puckHandlers = {
    onPointerDown: (event: Parameters<typeof drag.onPointerDown>[0]) => {
      draggingRef.current = true;
      drag.onPointerDown(event);
    },
    onPointerMove: drag.onPointerMove,
    onPointerUp: (event: Parameters<typeof drag.onPointerUp>[0]) => {
      drag.onPointerUp(event);
      draggingRef.current = false;
    },
    onPointerCancel: (event: Parameters<typeof drag.onPointerCancel>[0]) => {
      drag.onPointerCancel(event);
      draggingRef.current = false;
    },
    onClick: drag.onClick,
  };

  const rotateHandlers = {
    onPointerDown: (event: Parameters<typeof rotate.onPointerDown>[0]) => {
      cancelAnimationFrame(inertia.current);
      rotate.onPointerDown(event);
    },
    onPointerMove: rotate.onPointerMove,
    onPointerUp: rotate.onPointerUp,
    onPointerCancel: rotate.onPointerCancel,
    consumeClick: rotate.consumeClick,
  };

  const optionRotateHandlers = {
    onPointerDown: (event: Parameters<typeof optionRotate.onPointerDown>[0]) => {
      cancelAnimationFrame(optionInertia.current);
      optionRotate.onPointerDown(event);
    },
    onPointerMove: optionRotate.onPointerMove,
    onPointerUp: optionRotate.onPointerUp,
    onPointerCancel: optionRotate.onPointerCancel,
    consumeClick: optionRotate.consumeClick,
  };

  if (!active) return null;
  if (typeof document === "undefined") return null;

  const appearMs = reduce ? 120 : bloom.durationMs;
  const appearEase = reduce ? "ease" : bloom.easing;
  const useSheet = chrome.compact || chrome.pointer === "coarse";

  return createPortal(
    <>
      <div ref={overlayRef} className={styles.overlay} data-ic-radial="">
        <div
          ref={wrapRef}
          className={styles.host}
          data-ic-radial-wrap=""
          data-radial-host=""
          style={{
            opacity: entered ? 1 : 0,
            transition: `opacity ${appearMs}ms ${reduce ? "ease" : appearEase}`,
          }}
        >
          <Puck tool={tool} faded={faded} {...puckHandlers} />
          <PinnedPlay fit={fit} ringShown={open || closing} />
          {open ? (
            <RadialConnect
              epoch={selectionEpoch}
              onConnect={(id) => {
                useUI.getState().setConnectFrom(id);
                closeRing();
              }}
            />
          ) : null}
          {import.meta.env.DEV && radialDebugEnabled() ? <RadialDebug puck={puckEl} /> : null}
          <ToolRing
            homeOffset={homeOffset}
            fit={fit}
            open={open}
            closing={closing}
            spinning={spinning}
            blooming={blooming}
            reduceMotion={reduce}
            rotatorRef={rotatorRef}
            rotateHandlers={rotateHandlers}
            onPick={pickSlot}
            onMore={() => setMoreOpen(!moreOpen)}
          />
          <OptionArc
            offsetDeg={optionOffset}
            open={open}
            closing={closing}
            spinning={optionSpinning}
            reduceMotion={reduce}
            tool={tool}
            rotatorRef={optionRotatorRef}
            rotateHandlers={optionRotateHandlers}
          />
        </div>
      </div>
      {moreOpen ? (
        useSheet ? (
          <MoreSheet chrome={chrome} />
        ) : (
          <MorePopover chrome={chrome} origin="radial" anchor={puckPx} />
        )
      ) : null}
    </>,
    document.body,
  );
}

function RadialConnect({ epoch, onConnect }: { epoch: number; onConnect: (id: string) => void }) {
  void epoch;
  const id = scene.selectedIds.length === 1 ? scene.selectedIds[0] : undefined;
  const shape = id ? scene.shapes.find((item) => item.id === id) : undefined;
  if (!shape || !isBindableShape(shape)) return null;
  return (
    <button type="button" className={styles.connect} onClick={() => onConnect(shape.id)}>
      Connect
    </button>
  );
}
