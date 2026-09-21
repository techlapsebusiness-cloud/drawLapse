import { useEffect, useRef, useState } from "react";
import { applyTraceEvent } from "./applyOptions";
import { emptyScene, loadEngine, traces } from "./loadEngine";
import { TRACE_VIEW_H, TRACE_VIEW_W, type TraceDoc, type TraceEvent } from "./traceTypes";

type ToolDemoProps = {
  trace: string;
  poster: string;
  alt: string;
};

export function ToolDemo({ trace, poster, alt }: ToolDemoProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const wetRef = useRef<HTMLCanvasElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const captionRef = useRef<HTMLParagraphElement>(null);
  const [ready, setReady] = useState(false);
  const [wantPlay, setWantPlay] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    const view = viewRef.current;
    const paper = paperRef.current;
    const live = liveRef.current;
    const wet = wetRef.current;
    if (!host || !view || !paper || !live || !wet) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hoverPause = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (reduced && !wantPlay) return;

    const loader = traces[`../../content/traces/${trace}.json`];
    if (!loader) return;

    let cancelled = false;
    let stopRender: (() => void) | undefined;
    let unbind: (() => void) | undefined;
    let raf = 0;
    let playing = false;
    let paused = false;
    let inView = false;
    let clock = 0;
    let last = 0;
    let index = 0;
    let buttons = 0;
    let cursor = { x: 80, y: 80 };
    let doc: TraceDoc | null = null;
    let scene: unknown = emptyScene();

    const placeCursor = (x: number, y: number, pressed: boolean): void => {
      const node = cursorRef.current;
      if (!node) return;
      node.style.left = `${(x / TRACE_VIEW_W) * 100}%`;
      node.style.top = `${(y / TRACE_VIEW_H) * 100}%`;
      node.dataset.pressed = pressed ? "true" : "false";
    };

    const apply = (event: TraceEvent): void => {
      if (event.type === "cursor") {
        cursor = { x: event.x, y: event.y };
        placeCursor(event.x, event.y, false);
        return;
      }
      if (event.type === "caption") {
        if (captionRef.current) captionRef.current.textContent = event.value;
        return;
      }
      if (event.type === "reset") {
        void loadEngine().then((engine) => {
          engine.applyDocument(scene);
          if (doc) fitCamera(engine, doc.viewport);
        });
        if (captionRef.current) captionRef.current.textContent = "";
        buttons = 0;
        placeCursor(cursor.x, cursor.y, false);
        return;
      }
      if (event.type === "tool" || event.type === "option") {
        void applyTraceEvent(event);
        return;
      }
      if (event.type === "wheel") {
        cursor = { x: event.x, y: event.y };
        fireWheel(view, event.x, event.y, event.dy);
        placeCursor(event.x, event.y, false);
        return;
      }
      if (event.type === "pointerdown") {
        cursor = { x: event.x, y: event.y };
        buttons = 1;
        fire(view, "pointerdown", event.x, event.y, event.p ?? 0.5, 1);
        placeCursor(event.x, event.y, true);
        return;
      }
      if (event.type === "pointermove") {
        cursor = { x: event.x, y: event.y };
        fire(view, "pointermove", event.x, event.y, event.p ?? 0.5, buttons);
        placeCursor(event.x, event.y, buttons > 0);
        return;
      }
      fire(view, "pointerup", cursor.x, cursor.y, 0, 0);
      buttons = 0;
      placeCursor(cursor.x, cursor.y, false);
    };

    const fitCamera = (engine: Awaited<ReturnType<typeof loadEngine>>, viewport: TraceDoc["viewport"]): void => {
      const rect = view.getBoundingClientRect();
      engine.scene.camera.x = viewport.x;
      engine.scene.camera.y = viewport.y;
      engine.scene.camera.scale = (viewport.scale || 1) * (rect.width / TRACE_VIEW_W);
      engine.markPaperDirty();
    };

    const restart = (engine: Awaited<ReturnType<typeof loadEngine>>): void => {
      clock = 0;
      index = 0;
      buttons = 0;
      engine.applyDocument(scene);
      if (doc) fitCamera(engine, doc.viewport);
      if (captionRef.current) captionRef.current.textContent = "";
    };

    const tick = (stamp: number): void => {
      if (!playing || cancelled || !doc) return;
      if (!paused && !document.hidden) {
        clock += stamp - last;
        while (index < doc.events.length) {
          const event = doc.events[index];
          if (!event || event.t > clock) break;
          apply(event);
          index += 1;
        }
        if (clock >= doc.duration + doc.loopPause) {
          void loadEngine().then(restart);
        }
      }
      last = stamp;
      raf = window.requestAnimationFrame(tick);
    };

    const start = (engine: Awaited<ReturnType<typeof loadEngine>>): void => {
      if (playing || cancelled) return;
      if (!stopRender) {
        stopRender = engine.startRenderer(paper, live, wet, view);
        if (doc) fitCamera(engine, doc.viewport);
      }
      playing = true;
      last = performance.now();
      raf = window.requestAnimationFrame(tick);
      setReady(true);
    };
    const stop = (): void => {
      playing = false;
      window.cancelAnimationFrame(raf);
      stopRender?.();
      stopRender = undefined;
    };

    const boot = async (): Promise<void> => {
      const [engine, raw] = await Promise.all([loadEngine(), loader()]);
      if (cancelled) return;
      doc = raw as unknown as TraceDoc;
      scene = doc.initialScene ?? emptyScene();
      engine.applyDocument(scene);
      if (doc) fitCamera(engine, doc.viewport);
      unbind = engine.bindInput(view, { windowKeys: false });

      const io = new IntersectionObserver(
        ([entry]) => {
          inView = Boolean(entry?.isIntersecting);
          if (inView && !document.hidden) start(engine);
          else stop();
        },
        { threshold: 0.35 },
      );
      io.observe(host);

      const onVis = (): void => {
        if (document.hidden) stop();
        else if (inView) start(engine);
      };
      const onHover = (): void => {
        if (hoverPause) paused = true;
      };
      const onLeave = (): void => {
        paused = false;
      };
      const onClick = (): void => {
        restart(engine);
        paused = false;
        if (!playing) start(engine);
      };
      document.addEventListener("visibilitychange", onVis);
      host.addEventListener("mouseenter", onHover);
      host.addEventListener("mouseleave", onLeave);
      host.addEventListener("click", onClick);

      cleanup = () => {
        io.disconnect();
        document.removeEventListener("visibilitychange", onVis);
        host.removeEventListener("mouseenter", onHover);
        host.removeEventListener("mouseleave", onLeave);
        host.removeEventListener("click", onClick);
        stop();
        unbind?.();
        stopRender?.();
      };
    };

    let cleanup: (() => void) | undefined;
    void boot();
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [trace, wantPlay]);

  const reduced =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  return (
    <div ref={hostRef} className="toolDemo" role="img" aria-label={alt}>
      {ready ? null : <img className="toolDemoPoster" src={poster} alt="" width={720} height={420} />}
      <div ref={viewRef} className="toolDemoView">
        <canvas ref={paperRef} className="toolDemoLayer" />
        <canvas ref={liveRef} className="toolDemoLayer" />
        <canvas ref={wetRef} className="toolDemoLayer" />
        <div ref={cursorRef} className="toolDemoCursor" aria-hidden="true" />
        <p ref={captionRef} className="toolDemoCaption" />
      </div>
      {reduced && !wantPlay ? (
        <button type="button" className="toolDemoPlay" onClick={() => setWantPlay(true)}>
          Play
        </button>
      ) : null}
    </div>
  );
}

function fire(
  el: HTMLElement,
  type: string,
  x: number,
  y: number,
  pressure: number,
  buttons: number,
): void {
  const rect = el.getBoundingClientRect();
  el.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      pointerType: "pen",
      clientX: rect.left + (x / TRACE_VIEW_W) * rect.width,
      clientY: rect.top + (y / TRACE_VIEW_H) * rect.height,
      pressure,
      buttons,
      button: type === "pointermove" ? -1 : 0,
    }),
  );
}

function fireWheel(el: HTMLElement, x: number, y: number, dy: number): void {
  const rect = el.getBoundingClientRect();
  el.dispatchEvent(
    new WheelEvent("wheel", {
      bubbles: true,
      cancelable: true,
      clientX: rect.left + (x / TRACE_VIEW_W) * rect.width,
      clientY: rect.top + (y / TRACE_VIEW_H) * rect.height,
      deltaY: dy,
    }),
  );
}
