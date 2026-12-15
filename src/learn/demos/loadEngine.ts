export type DemoEngine = {
  applyDocument: (doc: unknown, name?: string) => void;
  markPaperDirty: () => void;
  paintScene: (
    ctx: CanvasRenderingContext2D,
    opts: {
      camera: { x: number; y: number; scale: number };
      viewWidth: number;
      viewHeight: number;
      pixelRatio?: number;
      grid?: boolean;
      selection?: boolean;
    },
  ) => void;
  startRenderer: (
    paper: HTMLCanvasElement,
    live: HTMLCanvasElement,
    wet: HTMLCanvasElement,
    viewport: HTMLElement,
  ) => () => void;
  bindInput: (el: HTMLElement, opts?: { windowKeys?: boolean }) => () => void;
  drawLive: (ctx: CanvasRenderingContext2D, tMs: number) => void;
  setLivePlaying: (next: boolean) => void;
  bindLiveVisibility: () => () => void;
  scene: { camera: { x: number; y: number; scale: number } };
  fitToContent: (viewWidth: number, viewHeight: number, padding?: number) => void;
};

let pending: Promise<DemoEngine> | null = null;

export function loadEngine(): Promise<DemoEngine> {
  pending ??= Promise.all([
    import("../../marketing-engine/engine/persist"),
    import("../../marketing-engine/engine/render"),
    import("../../marketing-engine/engine/input"),
    import("../../marketing-engine/engine/live"),
    import("../../marketing-engine/engine/scene"),
    import("../../marketing-engine/engine/camera"),
  ]).then(([persist, render, input, live, sceneMod, camera]) => ({
    applyDocument: persist.applyDocument as DemoEngine["applyDocument"],
    paintScene: render.paintScene,
    startRenderer: render.startRenderer,
    bindInput: input.bindInput,
    drawLive: live.drawLive,
    setLivePlaying: live.setLivePlaying,
    bindLiveVisibility: live.bindLiveVisibility,
    scene: sceneMod.scene,
    markPaperDirty: sceneMod.markPaperDirty,
    fitToContent: camera.fitToContent,
  }));
  return pending;
}

export const traces = import.meta.glob("../../content/traces/*.json", { import: "default" });
export const scenes = import.meta.glob("../../content/scenes/*.json", { import: "default" });

export function emptyScene(): unknown {
  return {
    version: 1,
    name: "demo",
    camera: { x: 0, y: 0, scale: 1 },
    strokes: [],
    shapes: [],
    connectors: [],
  };
}
