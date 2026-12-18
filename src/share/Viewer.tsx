import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createCanvas } from "../canvas/persist";
import { applyView, drawItem, nodesById, replaceInkSwap } from "../canvas/render";
import { contentBox } from "../canvas/export";
import { deserializeScene, type Scene } from "../canvas/scene";
import { THEME_INK, THEME_PAPER } from "../ui/settings";
import { fetchSharedBlob } from "./cloud";
import { keyFromHash, openScene } from "./seal";

type Status = "loading" | "ok" | "off" | "expired" | "missing" | "bad";

const COPY: Record<Exclude<Status, "loading" | "ok">, string> = {
  off: "This link has been turned off.",
  expired: "This link has expired.",
  missing: "This link is no longer available.",
  bad: "This link is incomplete or corrupted.",
};

function shareStatus(): Status {
  const id = location.pathname.split("/").filter(Boolean).pop() ?? "";
  return id && keyFromHash(location.hash) ? "loading" : "bad";
}

export function Viewer() {
  const [status, setStatus] = useState<Status>(shareStatus);
  const [scene, setScene] = useState<Scene | null>(null);
  const [name, setName] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const view = useRef({ x: 0, y: 0, zoom: 1 });

  useEffect(() => {
    const id = location.pathname.split("/").filter(Boolean).pop() ?? "";
    const key = keyFromHash(location.hash);
    if (!id || !key) return;
    let dead = false;
    fetchSharedBlob(id)
      .then(async (blob) => {
        if (dead) return;
        if (blob.status !== "ok") {
          setStatus(blob.status);
          return;
        }
        try {
          const json = await openScene(blob.bytes, key);
          const next = deserializeScene(json);
          if (dead) return;
          setScene(next);
          setName(blob.name || next.name);
          setStatus("ok");
        } catch {
          if (!dead) setStatus("bad");
        }
      })
      .catch(() => {
        if (!dead) setStatus("missing");
      });
    return () => {
      dead = true;
    };
  }, []);

  useEffect(() => {
    if (!scene) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const box = contentBox(scene.items) ?? { minX: -32, minY: -32, maxX: 96, maxY: 96 };
    const paint = (): void => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = THEME_PAPER.paper;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const prev = replaceInkSwap(new Map([[THEME_INK.night, THEME_INK.paper]]));
      try {
        applyView(ctx, view.current, dpr);
        const nodes = nodesById(scene.items);
        for (const item of scene.items) drawItem(ctx, item, nodes);
      } finally {
        replaceInkSwap(prev);
      }
    };
    const fit = (): void => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const zoom = Math.min(w / (box.maxX - box.minX), h / (box.maxY - box.minY));
      view.current = { x: box.minX, y: box.minY, zoom: Number.isFinite(zoom) && zoom > 0 ? zoom : 1 };
      paint();
    };
    fit();
    const onResize = (): void => paint();
    window.addEventListener("resize", onResize);
    let drag: { x: number; y: number } | null = null;
    const down = (e: PointerEvent): void => {
      drag = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent): void => {
      if (!drag) return;
      view.current = {
        ...view.current,
        x: view.current.x - (e.clientX - drag.x) / view.current.zoom,
        y: view.current.y - (e.clientY - drag.y) / view.current.zoom,
      };
      drag = { x: e.clientX, y: e.clientY };
      paint();
    };
    const up = (): void => {
      drag = null;
    };
    const wheel = (e: WheelEvent): void => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const next = Math.min(8, Math.max(0.1, view.current.zoom * Math.exp(-e.deltaY * 0.001)));
      const wx = view.current.x + sx / view.current.zoom;
      const wy = view.current.y + sy / view.current.zoom;
      view.current = { x: wx - sx / next, y: wy - sy / next, zoom: next };
      paint();
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("wheel", wheel, { passive: false });
    return () => {
      window.removeEventListener("resize", onResize);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("wheel", wheel);
    };
  }, [scene]);

  const openCopy = (): void => {
    if (!scene) return;
    const now = Date.now();
    void createCanvas({ ...scene, createdAt: now, updatedAt: now }).then((id) => {
      location.assign(`/canvas/${id}`);
    });
  };

  if (status !== "ok" || !scene) {
    const message = status === "loading" || status === "ok" ? "Opening the shared canvas…" : COPY[status];
    return (
      <main style={page}>
        <p>{message}</p>
      </main>
    );
  }

  return (
    <main style={page}>
      <header style={bar}>
        <strong>{name}</strong>
        <span style={{ color: "#a39e93" }}>shared read-only</span>
        <span style={{ flex: 1 }} />
        <button type="button" style={button} onClick={openCopy}>
          Open a copy
        </button>
      </header>
      <canvas ref={canvasRef} style={{ width: "100%", height: "calc(100dvh - 48px)", touchAction: "none" }} />
    </main>
  );
}

const page: CSSProperties = {
  margin: 0,
  minHeight: "100dvh",
  background: "#f7f5f0",
  color: "#1e1e1e",
  font: "14px/1.4 ui-sans-serif, system-ui, sans-serif",
};

const bar: CSSProperties = {
  height: 48,
  display: "flex",
  alignItems: "center",
  gap: 12,
  padding: "0 16px",
  borderBottom: "1px solid #e4e0d8",
};

const button: CSSProperties = {
  height: 32,
  padding: "0 12px",
  border: "1px solid #1e1e1e",
  background: "transparent",
  color: "inherit",
  cursor: "pointer",
};
