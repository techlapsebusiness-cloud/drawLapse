/** Event-driven rAF: sleeps when idle, runs while Live/laser/wet need paint. */

let raf = 0;
let running = false;
let hidden = false;
let tick: ((now: number) => boolean) | null = null;
let lastInteract = 0;
let lastFrameMs = 0;
let sleeping = true;

const INTERACT_MS = 480;
const LIVE_IDLE_MS = 20;

export function noteInteraction(now = performance.now()): void {
  lastInteract = now;
  scheduleFrame();
}

export function isInteractHot(now = performance.now()): boolean {
  return now - lastInteract < INTERACT_MS;
}

export function scheduleFrame(): void {
  if (!running || hidden || raf !== 0 || !tick) return;
  sleeping = false;
  raf = requestAnimationFrame(onFrame);
}

function onFrame(now: number): void {
  raf = 0;
  if (!running || hidden || !tick) {
    sleeping = true;
    return;
  }
  const t0 = performance.now();
  const again = tick(now);
  lastFrameMs = performance.now() - t0;
  if (again) scheduleFrame();
  else sleeping = true;
}

export function startFrameLoop(draw: (now: number) => boolean): () => void {
  running = true;
  tick = draw;
  hidden = typeof document !== "undefined" && document.hidden;
  const onVis = (): void => {
    hidden = document.hidden;
    if (hidden) {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      sleeping = true;
      return;
    }
    scheduleFrame();
  };
  const onPageHide = (): void => {
    hidden = true;
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    sleeping = true;
  };
  document.addEventListener("visibilitychange", onVis);
  window.addEventListener("pagehide", onPageHide);
  scheduleFrame();
  return () => {
    running = false;
    tick = null;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    sleeping = true;
    document.removeEventListener("visibilitychange", onVis);
    window.removeEventListener("pagehide", onPageHide);
  };
}

export function isFrameSleeping(): boolean {
  return sleeping;
}

export function getLastFrameMs(): number {
  return lastFrameMs;
}

export function isTabHidden(): boolean {
  return hidden;
}

export function liveIdleMinMs(): number {
  return LIVE_IDLE_MS;
}
