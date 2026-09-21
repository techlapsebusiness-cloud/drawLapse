import { useEffect, useRef, useState } from "react";
import { loadEngine, scenes } from "./loadEngine";

type LiveDemoProps = {
  scene: string;
  poster: string;
  alt: string;
};

export function LiveDemo({ scene, poster, alt }: LiveDemoProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [wantPlay, setWantPlay] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    const paper = paperRef.current;
    const liveCanvas = liveRef.current;
    if (!host || !paper || !liveCanvas) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hoverPause = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (reduced && !wantPlay) return;

    const loader = scenes[`../../content/scenes/${scene}.json`];
    if (!loader) return;

    let cancelled = false;
    let raf = 0;
    let running = false;
    let paused = false;
    let inView = false;
    let stopLiveVis: (() => void) | undefined;

    const boot = async (): Promise<void> => {
      const [engine, raw] = await Promise.all([loadEngine(), loader()]);
      if (cancelled) return;
      engine.applyDocument(raw);
      engine.setLivePlaying(true);
      stopLiveVis = engine.bindLiveVisibility();

      const paintPaper = (): void => {
        const rect = host.getBoundingClientRect();
        const cssW = Math.max(8, Math.round(rect.width));
        const cssH = Math.max(8, Math.round(rect.height));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        for (const canvas of [paper, liveCanvas]) {
          canvas.width = Math.round(cssW * dpr);
          canvas.height = Math.round(cssH * dpr);
          canvas.style.width = `${cssW}px`;
          canvas.style.height = `${cssH}px`;
        }
        engine.fitToContent(cssW, cssH, 36);
        const ctx = paper.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = "#1a1916";
        ctx.fillRect(0, 0, paper.width, paper.height);
        engine.paintScene(ctx, {
          camera: engine.scene.camera,
          viewWidth: cssW,
          viewHeight: cssH,
          pixelRatio: dpr,
          grid: false,
          selection: false,
        });
      };

      const drawFrame = (): void => {
        if (!running || cancelled) return;
        const ctx = liveCanvas.getContext("2d");
        if (ctx && !document.hidden && !paused) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, liveCanvas.width, liveCanvas.height);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.translate(engine.scene.camera.x, engine.scene.camera.y);
          ctx.scale(engine.scene.camera.scale, engine.scene.camera.scale);
          engine.drawLive(ctx, performance.now());
        }
        raf = window.requestAnimationFrame(drawFrame);
      };

      const start = (): void => {
        if (running || cancelled) return;
        running = true;
        paintPaper();
        raf = window.requestAnimationFrame(drawFrame);
        setReady(true);
      };
      const stop = (): void => {
        running = false;
        window.cancelAnimationFrame(raf);
      };

      const io = new IntersectionObserver(
        ([entry]) => {
          inView = Boolean(entry?.isIntersecting);
          if (inView && !document.hidden) start();
          else stop();
        },
        { threshold: 0.35 },
      );
      io.observe(host);

      const onVis = (): void => {
        if (document.hidden) stop();
        else if (inView) start();
      };
      const onHover = (): void => {
        if (hoverPause) paused = true;
      };
      const onLeave = (): void => {
        paused = false;
      };
      const onClick = (): void => {
        paused = false;
        if (!running) start();
      };
      const onResize = (): void => {
        if (running) paintPaper();
      };
      document.addEventListener("visibilitychange", onVis);
      host.addEventListener("mouseenter", onHover);
      host.addEventListener("mouseleave", onLeave);
      host.addEventListener("click", onClick);
      window.addEventListener("resize", onResize);

      cleanup = () => {
        io.disconnect();
        document.removeEventListener("visibilitychange", onVis);
        host.removeEventListener("mouseenter", onHover);
        host.removeEventListener("mouseleave", onLeave);
        host.removeEventListener("click", onClick);
        window.removeEventListener("resize", onResize);
        stop();
        stopLiveVis?.();
        engine.setLivePlaying(false);
      };
    };

    let cleanup: (() => void) | undefined;
    void boot();
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [scene, wantPlay]);

  const reduced =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  return (
    <div ref={hostRef} className="toolDemo" role="img" aria-label={alt}>
      {ready ? null : <img className="toolDemoPoster" src={poster} alt="" width={720} height={420} />}
      <canvas ref={paperRef} className="toolDemoLayer" />
      <canvas ref={liveRef} className="toolDemoLayer" />
      {reduced && !wantPlay ? (
        <button type="button" className="toolDemoPlay" onClick={() => setWantPlay(true)}>
          Play
        </button>
      ) : null}
    </div>
  );
}
