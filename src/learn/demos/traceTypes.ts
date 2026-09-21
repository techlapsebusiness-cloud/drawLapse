export type TraceEvent =
  | { t: number; type: "tool"; value: string }
  | { t: number; type: "option"; key: string; value: string | number | boolean }
  | { t: number; type: "cursor"; x: number; y: number }
  | { t: number; type: "pointerdown"; x: number; y: number; p?: number }
  | { t: number; type: "pointermove"; x: number; y: number; p?: number }
  | { t: number; type: "pointerup" }
  | { t: number; type: "wheel"; x: number; y: number; dy: number }
  | { t: number; type: "caption"; value: string }
  | { t: number; type: "reset" };

export type TraceDoc = {
  v: 1;
  duration: number;
  loopPause: number;
  viewport: { w: number; h: number; scale: number; x: number; y: number };
  initialScene: unknown;
  events: TraceEvent[];
};

export const TRACE_VIEW_W = 720;
export const TRACE_VIEW_H = 420;
