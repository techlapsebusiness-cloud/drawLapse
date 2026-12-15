import { scene } from "./scene";
import { hitTestConnectors, hitTestShapes, hitTestStrokes } from "./hit";
import { spatialQuery } from "./spatial";
import type { Connector, Shape, Stroke } from "./types";

function rect(i: number): Shape {
  const x = (i % 40) * 80;
  const y = Math.floor(i / 40) * 80;
  return {
    id: `s${i}`,
    kind: "rect",
    x,
    y,
    w: 56,
    h: 40,
    color: "#f0ece4",
    size: 3,
    bbox: [x, y, x + 56, y + 40],
  };
}

function ink(i: number): Stroke {
  const x = (i % 70) * 48;
  const y = Math.floor(i / 70) * 48;
  const points = [
    { x, y, p: 0.5 },
    { x: x + 24, y: y + 12, p: 0.5 },
    { x: x + 40, y: y + 4, p: 0.4 },
  ];
  return { id: `k${i}`, color: "#f0ece4", size: 3, points, bbox: [x, y, x + 40, y + 12] };
}

function arrow(i: number): Connector {
  const x = (i % 25) * 96;
  const y = Math.floor(i / 25) * 96;
  return {
    id: `c${i}`,
    start: { x, y },
    end: { x: x + 64, y: y + 24 },
    color: "#f0ece4",
    size: 3,
  };
}

export function loadBenchmarkScene(counts = { shapes: 1000, strokes: 5000, connectors: 500 }): void {
  scene.shapes = Array.from({ length: counts.shapes }, (_, i) => rect(i));
  scene.strokes = Array.from({ length: counts.strokes }, (_, i) => ink(i));
  scene.connectors = Array.from({ length: counts.connectors }, (_, i) => arrow(i));
  scene.selectedIds = [];
}

export function measureHits(samples = 80): { ms: number; hits: number } {
  const t0 = performance.now();
  let hits = 0;
  for (let i = 0; i < samples; i++) {
    const x = (i * 97) % 3200;
    const y = (i * 53) % 1800;
    if (
      hitTestConnectors(scene.connectors, x, y) >= 0 ||
      hitTestShapes(scene.shapes, x, y) >= 0 ||
      hitTestStrokes(scene.strokes, x, y, 8) >= 0
    ) {
      hits += 1;
    }
  }
  return { ms: performance.now() - t0, hits };
}

export function measureSpatial(samples = 80): number {
  const t0 = performance.now();
  for (let i = 0; i < samples; i++) {
    const x = (i * 97) % 3200;
    const y = (i * 53) % 1800;
    spatialQuery([x - 40, y - 40, x + 40, y + 40]);
  }
  return performance.now() - t0;
}
