import assert from "node:assert/strict";
import { test } from "node:test";
import { drawLive } from "./live.ts";
import { quantizeFlowSpeed, quantizeHz, withLoop } from "./loop.ts";
import { scene } from "./scene.ts";
import type { BoxShape, Connector, StampKind } from "./types.ts";

// Arch stamp layout measures its title lazily via a 2D context. Deterministic widths are
// all this test needs, and the stub keeps the engine import graph browser-free.
if (!("document" in globalThis)) {
  Object.defineProperty(globalThis, "document", {
    value: {
      createElement: () => ({
        getContext: () => ({ font: "", measureText: (s: string) => ({ width: s.length * 7 }) }),
      }),
    },
    configurable: true,
  });
}

type Call = { op: string; args: unknown[] };

/**
 * Minimal recording stand-in for CanvasRenderingContext2D. drawLive only ever writes, so
 * capturing the ordered call list is enough to compare two moments in the animation.
 */
function recordingCtx(): { ctx: CanvasRenderingContext2D; calls: Call[] } {
  const calls: Call[] = [];
  const gradient = { addColorStop: () => undefined };
  const ctx = new Proxy(
    {},
    {
      get(_target, prop) {
        const name = String(prop);
        if (name === "canvas") return { width: 800, height: 600 };
        if (name === "globalAlpha" || name === "lineWidth") return 1;
        return (...args: unknown[]) => {
          calls.push({ op: name, args });
          if (name === "measureText") return { width: 10 };
          if (name.startsWith("create")) return gradient;
          return undefined;
        };
      },
      set(_target, prop, value) {
        calls.push({ op: `set:${String(prop)}`, args: [value] });
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

function round(text: string): string {
  // Floats also appear inside style strings like "rgba(255, 184, 77, 0.3378833357680032)",
  // and float noise can surface as exponent form such as 1.0628e-14.
  return text.replace(/-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi, (n) => Number.parseFloat(n).toFixed(4));
}

function canonical(calls: Call[]): string[] {
  return calls
    .map(({ op, args }) => round(`${op}(${args.map((a) => String(a)).join(",")})`))
    .sort();
}

/**
 * Compares frames as multisets of draw calls rather than ordered lists. Flow particles are
 * evenly spaced and identically styled, so after a full loop the same positions are painted
 * but the particle that draws first has rotated. The resulting image is identical, which is
 * what seamlessness means.
 */
function assertSameFrame(a: Call[], b: Call[], label: string): void {
  assert.ok(a.length > 0, `${label}: expected the live layer to draw something`);
  assert.deepEqual(canonical(b), canonical(a), `${label}: frame differs`);
}

function archStamp(id: string, stamp: StampKind, x: number): BoxShape {
  return {
    id,
    kind: "stamp",
    stamp,
    stampStyle: "arch",
    x,
    y: 0,
    w: 120,
    h: 96,
    color: "#f0ece4",
    size: 4,
    bbox: [x, 0, x + 120, 96],
  };
}

function sketchStamp(id: string, x: number): BoxShape {
  return {
    id,
    kind: "stamp",
    stamp: "hex",
    x,
    y: 200,
    w: 120,
    h: 96,
    color: "#f0ece4",
    size: 4,
    bbox: [x, 200, x + 120, 296],
  };
}

function buildScene(): void {
  // Paths of deliberately different lengths: flow period is length-dependent, which is
  // exactly what made the old fixed-speed loop drift.
  const connectors: Connector[] = [
    { id: "c1", start: { x: 0, y: 0 }, end: { x: 137, y: 0 }, color: "#f0ece4", size: 4 },
    { id: "c2", start: { x: 0, y: 50 }, end: { x: 611, y: 93 }, color: "#c0392b", size: 6 },
    { id: "c3", start: { x: 0, y: 90 }, end: { x: 59, y: 400 }, color: "#1d4ed8", size: 3 },
  ];
  const kinds: StampKind[] = [
    "server",
    "db",
    "cache",
    "queue",
    "gateway",
    "loadBalancer",
    "cdn",
    "monitor",
    "eventBus",
    "aws",
    "stripe",
    "postgres",
    "redis",
  ];
  scene.connectors = connectors;
  scene.shapes = [
    ...kinds.map((kind, i) => archStamp(`s${i}`, kind, i * 160)),
    sketchStamp("sketch", 0),
  ];
  scene.strokes = [];
}

for (const seconds of [4, 6, 8]) {
  test(`the live layer returns to its starting state after a ${seconds}s loop`, () => {
    buildScene();
    const first = recordingCtx();
    const last = recordingCtx();
    drawLive(first.ctx, 0, undefined, { loopSeconds: seconds });
    drawLive(last.ctx, seconds * 1000, undefined, { loopSeconds: seconds });
    assertSameFrame(first.calls, last.calls, `${seconds}s loop`);
  });
}

test("a mid-loop frame genuinely differs, so the clip is not a freeze-frame", () => {
  buildScene();
  const first = recordingCtx();
  const mid = recordingCtx();
  drawLive(first.ctx, 0, undefined, { loopSeconds: 6 });
  drawLive(mid.ctx, 2500, undefined, { loopSeconds: 6 });
  assert.notDeepEqual(mid.calls, first.calls);
});

test("without a loop length the animation is free-running and does not re-align", () => {
  buildScene();
  const first = recordingCtx();
  const later = recordingCtx();
  drawLive(first.ctx, 0);
  drawLive(later.ctx, 6000);
  assert.notDeepEqual(later.calls, first.calls);
});

test("quantizeHz snaps to a whole number of cycles per loop", () => {
  for (const loop of [4, 6, 8]) {
    for (const hz of [0.35, 0.55, 0.7, 1.1, 1.4, 3.1]) {
      const q = quantizeHz(hz, loop);
      const cycles = q * loop;
      assert.ok(Math.abs(cycles - Math.round(cycles)) < 1e-9, `${hz}Hz over ${loop}s`);
      assert.ok(cycles >= 1, "never snaps a visible animation down to standstill");
      assert.ok(Math.abs(q - hz) <= 0.5 / loop + 1e-9, "stays close to the nominal rate");
    }
  }
});

test("quantizeFlowSpeed snaps travel to whole particle spacings per loop", () => {
  for (const loop of [4, 6, 8]) {
    for (const spacing of [12, 45.5, 137, 400]) {
      const q = quantizeFlowSpeed(86, spacing, loop);
      const cycles = (q * loop) / spacing;
      assert.ok(Math.abs(cycles - Math.round(cycles)) < 1e-9, `spacing ${spacing} over ${loop}s`);
    }
  }
});

test("rates pass through untouched when no loop is active", () => {
  assert.equal(quantizeHz(0.55, null), 0.55);
  assert.equal(quantizeFlowSpeed(86, 137, null), 86);
  withLoop(null, () => {
    assert.equal(quantizeHz(0.55), 0.55);
  });
});
