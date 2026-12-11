import { scheduleFrame } from "./frame";
import { opacityOf, stepOf } from "./element";
import { scene } from "./scene";
import type { Connector, Shape, Stroke } from "./types";

let progress = 1;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

export function subscribeSteps(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function stepProgress(): number {
  return progress;
}

export function setStepProgress(next: number): void {
  progress = Math.min(1, Math.max(0, next));
  // #region agent log
  fetch("http://127.0.0.1:7492/ingest/a1c36740-69e3-4ac3-bc50-342eb97292c8",{method:"POST",headers:{"Content-Type":"application/json","X-Debug-Session-Id":"3bf319"},body:JSON.stringify({sessionId:"3bf319",runId:"pre-fix",hypothesisId:"E",location:"steps.ts:setStepProgress",message:"step progress",data:{progress,max:maxStep()},timestamp:Date.now()})}).catch(()=>{});
  // #endregion
  notify();
  scheduleFrame();
}

export function maxStep(): number {
  let max = 0;
  for (const shape of scene.shapes) max = Math.max(max, stepOf(shape));
  for (const stroke of scene.strokes) max = Math.max(max, stepOf(stroke));
  for (const connector of scene.connectors) max = Math.max(max, stepOf(connector));
  return max;
}

/**
 * Visibility for an element at the current (or given) playback progress.
 * Step 0 is always on. Later steps fade in across a short window around their slot.
 */
export function stepAlpha(item: Shape | Stroke | Connector, at = progress): number {
  const step = stepOf(item);
  if (step <= 0) return opacityOf(item);
  const total = Math.max(1, maxStep());
  const appear = step / total;
  const window = 0.08;
  if (at <= appear - window) return 0;
  const local = Math.min(1, Math.max(0, (at - (appear - window)) / window));
  return opacityOf(item) * local;
}

export function stepVisible(item: Shape | Stroke | Connector, at = progress): boolean {
  return stepAlpha(item, at) > 0.02;
}

export function connectorDrawOn(item: Connector, at = progress): number {
  const step = stepOf(item);
  if (step <= 0) return 1;
  const total = Math.max(1, maxStep());
  const appear = step / total;
  const window = 0.12;
  if (at <= appear - window) return 0;
  return Math.min(1, Math.max(0, (at - (appear - window)) / window));
}
