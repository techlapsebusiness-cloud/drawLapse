import { useEffect, useRef, useState } from "react";
import type { CanvasDocument } from "../engine/persist";
import demoScene from "./demo-scene.json";

export function HeroCanvas() {
  const hostRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    const paper = paperRef.current;
    const liveCanvas = liveRef.current;
    if (!host || !paper || !liveCanvas) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    let cancelled = false;
    let raf = 0;
    let running = false;
    let inView = false;
    let stopLiveVis: (() => void) | undefined;

    const boot = async (): Promise<void> => {
      const [{ applyDocument }, { paintScene }, liveApi, { scene }, { fitToContent }] = await Promise.all([
        import("../engine/persist"),
        import("../engine/render"),
        import("../engine/live"),
        import("../engine/scene"),
        import("../engine/camera"),
      ]);
      if (cancelled) return;

      applyDocument(demoScene as unknown as CanvasDocument);
      liveApi.setLivePlaying(true);
      stopLiveVis = liveApi.bindLiveVisibility();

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
        fitToContent(cssW, cssH, 36);
        const ctx = paper.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = "#1a1916";
        ctx.fillRect(0, 0, paper.width, paper.height);
        paintScene(ctx, {
          camera: scene.camera,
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
        if (ctx && !document.hidden) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, liveCanvas.width, liveCanvas.height);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.translate(scene.camera.x, scene.camera.y);
          ctx.scale(scene.camera.scale, scene.camera.scale);
          liveApi.drawLive(ctx, performance.now());
        }
        raf = window.requestAnimationFrame(drawFrame);
      };

      const start = (): void => {
        if (running || cancelled) return;
        running = true;
        paintPaper();
        raf = window.requestAnimationFrame(drawFrame);
        if (!cancelled) setLive(true);
      };

      const stop = (): void => {
        running = false;
        window.cancelAnimationFrame(raf);
      };

      const onResize = (): void => {
        if (running) paintPaper();
      };

      const io = new IntersectionObserver(
        ([entry]) => {
          inView = Boolean(entry?.isIntersecting);
          if (inView && !document.hidden) start();
          else stop();
        },
        { threshold: 0.2 },
      );
      io.observe(host);

      const onVis = (): void => {
        if (document.hidden) stop();
        else if (inView) start();
      };
      document.addEventListener("visibilitychange", onVis);
      window.addEventListener("resize", onResize);

      const dispose = (): void => {
        io.disconnect();
        document.removeEventListener("visibilitychange", onVis);
        window.removeEventListener("resize", onResize);
        stop();
        stopLiveVis?.();
        liveApi.setLivePlaying(false);
      };
      if (cancelled) {
        dispose();
        return;
      }
      cleanup = dispose;
    };

    let cleanup: (() => void) | undefined;
    void boot();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  return (
    <div ref={hostRef} className="stageLayers" data-ready={live ? "true" : "false"}>
      <canvas ref={paperRef} aria-hidden="true" />
      <canvas ref={liveRef} aria-hidden="true" />
    </div>
  );
}
