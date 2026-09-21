import { mkdirSync, writeFileSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(new URL(".", import.meta.url)));
const outDir = join(root, "src/content/traces");
const sceneDir = join(root, "src/content/scenes");
mkdirSync(outDir, { recursive: true });
mkdirSync(sceneDir, { recursive: true });

const twoBoxes = {
  version: 1,
  name: "demo",
  camera: { x: 0, y: 0, scale: 1 },
  strokes: [],
  shapes: [
    box("a", "rect", 80, 140, 150, 96, "API"),
    box("b", "rect", 470, 160, 150, 96, "DB"),
  ],
  connectors: [],
};

const frameScene = {
  version: 1,
  name: "demo",
  camera: { x: 0, y: 0, scale: 1 },
  strokes: [],
  shapes: [
    box("frame", "frame", 80, 70, 360, 260, "Checkout"),
    box("note", "note", 120, 140, 160, 100, "Pay here"),
  ],
  connectors: [],
};

function box(id, kind, x, y, w, h, text) {
  return { id, kind, x, y, w, h, color: "#f0ece4", size: 2, fill: "none", text, bbox: [x, y, x + w, y + h] };
}

function doc(events, extra = {}) {
  const duration = extra.duration ?? events.at(-1)?.t ?? 0;
  return {
    v: 1,
    duration,
    loopPause: extra.loopPause ?? 900,
    viewport: { w: 720, h: 420, scale: 1, x: 0, y: 0 },
    initialScene: extra.initialScene ?? null,
    events,
  };
}

function curve(t0, n, fn) {
  const events = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const { x, y, p } = fn(u);
    const t = t0 + i * 32;
    if (i === 0) events.push(p != null && p !== 0.5 ? { t, type: "pointerdown", x, y, p } : { t, type: "pointerdown", x, y });
    else events.push(p != null && p !== 0.5 ? { t, type: "pointermove", x, y, p } : { t, type: "pointermove", x, y });
  }
  events.push({ t: t0 + n * 32, type: "pointerup" });
  return events;
}

function travel(t0, x0, y0, x1, y1, n = 8) {
  const events = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    events.push({
      t: t0 + i * 32,
      type: "cursor",
      x: Math.round(x0 + (x1 - x0) * u),
      y: Math.round(y0 + (y1 - y0) * u),
    });
  }
  return events;
}

const traces = {
  "the-canvas": doc([
    { t: 0, type: "tool", value: "hand" },
    ...travel(80, 200, 200, 360, 180),
    ...curve(400, 18, (u) => ({ x: Math.round(360 - u * 140), y: Math.round(180 + u * 40) })),
    { t: 1100, type: "caption", value: "Drag to pan" },
    { t: 1400, type: "wheel", x: 360, y: 210, dy: -180 },
    { t: 1600, type: "wheel", x: 360, y: 210, dy: -160 },
    { t: 1800, type: "caption", value: "Scroll to zoom" },
    { t: 2600, type: "reset" },
  ]),
  pencil: doc([
    { t: 0, type: "tool", value: "pen" },
    { t: 80, type: "option", key: "width", value: 2 },
    ...curve(200, 16, (u) => ({ x: Math.round(80 + u * 200), y: 90 })),
    { t: 800, type: "option", key: "width", value: 8 },
    ...curve(900, 16, (u) => ({ x: Math.round(80 + u * 220), y: 180 })),
    { t: 1500, type: "option", key: "width", value: 18 },
    ...curve(1600, 16, (u) => ({ x: Math.round(80 + u * 240), y: 280 })),
    { t: 2200, type: "caption", value: "Six widths" },
    { t: 3000, type: "reset" },
  ]),
  "pressure-tilt": doc([
    { t: 0, type: "tool", value: "pen" },
    { t: 80, type: "option", key: "width", value: 12 },
    ...curve(200, 72, (u) => {
      const x = Math.round(70 + u * 560);
      const y = Math.round(250 + Math.sin(u * Math.PI * 2.2) * 70);
      const p = Math.round((0.18 + 0.78 * Math.sin(u * Math.PI)) * 100) / 100;
      return { x, y, p };
    }),
    { t: 2600, type: "caption", value: "Pressure varies width" },
    { t: 3200, type: "reset" },
  ]),
  "ink-stays-ink": doc([
    { t: 0, type: "tool", value: "pen" },
    ...curve(200, 28, (u) => ({
      x: Math.round(120 + u * 420 + Math.sin(u * 18) * 16),
      y: Math.round(160 + Math.sin(u * 6) * 70),
    })),
    { t: 1300, type: "caption", value: "Ink stays ink" },
    { t: 2200, type: "reset" },
  ]),
  "stroke-recognition": doc([
    { t: 0, type: "tool", value: "pen" },
    ...curve(200, 36, (u) => {
      const a = u * Math.PI * 2;
      return { x: Math.round(360 + Math.cos(a) * 90), y: Math.round(210 + Math.sin(a) * 90) };
    }),
    { t: 1500, type: "caption", value: "A loop becomes a circle" },
    { t: 2400, type: "reset" },
  ]),
  shapes: doc([
    { t: 0, type: "tool", value: "rect" },
    ...travel(80, 120, 80, 140, 110),
    ...curve(400, 20, (u) => ({ x: Math.round(140 + u * 180), y: Math.round(110 + u * 110) })),
    { t: 1200, type: "tool", value: "circle" },
    ...travel(1280, 400, 100, 430, 120),
    ...curve(1600, 16, (u) => ({ x: Math.round(430 + u * 90), y: Math.round(120 + u * 90) })),
    { t: 2300, type: "caption", value: "Drag a shape" },
    { t: 3100, type: "reset" },
  ]),
  "sticky-notes": doc([
    { t: 0, type: "tool", value: "note" },
    ...travel(80, 200, 80, 240, 140),
    { t: 400, type: "pointerdown", x: 240, y: 140 },
    { t: 560, type: "pointerup" },
    { t: 900, type: "caption", value: "Click to place a note" },
    { t: 1800, type: "reset" },
  ]),
  frames: doc(
    [
      { t: 0, type: "tool", value: "select" },
      ...travel(80, 200, 180, 280, 190),
      { t: 400, type: "pointerdown", x: 280, y: 190 },
      ...curve(448, 14, (u) => ({ x: Math.round(280 + u * 160), y: Math.round(190 + u * 20) })),
      { t: 1100, type: "caption", value: "Items move with the frame" },
      { t: 2000, type: "reset" },
    ],
    { initialScene: frameScene },
  ),
  text: doc([
    { t: 0, type: "tool", value: "text" },
    ...travel(80, 180, 120, 220, 180),
    { t: 400, type: "pointerdown", x: 220, y: 180 },
    { t: 520, type: "pointerup" },
    { t: 800, type: "caption", value: "Click the canvas to type" },
    { t: 1700, type: "reset" },
  ]),
  eraser: doc([
    { t: 0, type: "tool", value: "pen" },
    ...curve(160, 20, (u) => ({ x: Math.round(120 + u * 400), y: Math.round(200 + Math.sin(u * 8) * 24) })),
    { t: 900, type: "tool", value: "eraser" },
    ...travel(1000, 120, 200, 200, 200),
    ...curve(1300, 16, (u) => ({ x: Math.round(200 + u * 280), y: 200 })),
    { t: 2000, type: "caption", value: "Erase a stroke" },
    { t: 2800, type: "reset" },
  ]),
  "arrows-bind": doc(
    [
      { t: 0, type: "tool", value: "arrow" },
      ...travel(80, 230, 188, 230, 188),
      { t: 320, type: "pointerdown", x: 230, y: 188 },
      ...curve(352, 16, (u) => ({ x: Math.round(230 + u * 240), y: Math.round(188 + u * 20) })),
      { t: 1000, type: "caption", value: "Binds to the outline" },
      { t: 1900, type: "reset" },
    ],
    { initialScene: twoBoxes },
  ),
  "connector-routes": doc(
    [
      { t: 0, type: "tool", value: "arrow" },
      { t: 80, type: "option", key: "route", value: "curve" },
      { t: 200, type: "pointerdown", x: 230, y: 188 },
      ...curve(232, 18, (u) => ({ x: Math.round(230 + u * 240), y: Math.round(188 - Math.sin(u * Math.PI) * 70) })),
      { t: 900, type: "caption", value: "Straight, curve, or Z" },
      { t: 1800, type: "reset" },
    ],
    { initialScene: twoBoxes },
  ),
  "connector-style": doc(
    [
      { t: 0, type: "tool", value: "arrow" },
      { t: 80, type: "option", key: "dashed", value: true },
      { t: 120, type: "option", key: "heads", value: "both" },
      { t: 240, type: "pointerdown", x: 230, y: 188 },
      ...curve(272, 14, (u) => ({ x: Math.round(230 + u * 240), y: Math.round(188 + u * 16) })),
      { t: 900, type: "caption", value: "Heads and dashes" },
      { t: 1800, type: "reset" },
    ],
    { initialScene: twoBoxes },
  ),
  "draw-connector": doc(
    [
      { t: 0, type: "tool", value: "pen" },
      ...travel(80, 230, 188, 230, 188),
      { t: 320, type: "pointerdown", x: 230, y: 188 },
      ...curve(352, 16, (u) => ({ x: Math.round(230 + u * 240), y: Math.round(188 + u * 18) })),
      { t: 1000, type: "caption", value: "Draw between two shapes" },
      { t: 1900, type: "reset" },
    ],
    { initialScene: twoBoxes },
  ),
  "arch-mode": doc([
    { t: 0, type: "option", key: "mode", value: "arch" },
    { t: 80, type: "option", key: "stamp", value: "server" },
    { t: 120, type: "tool", value: "stamp" },
    ...travel(200, 200, 100, 280, 160),
    { t: 520, type: "pointerdown", x: 280, y: 160 },
    { t: 640, type: "pointerup" },
    { t: 900, type: "caption", value: "Click once to place" },
    { t: 1800, type: "reset" },
  ]),
  "laser-pointer": doc([
    { t: 0, type: "tool", value: "laser" },
    { t: 160, type: "pointerdown", x: 140, y: 220 },
    ...curve(192, 24, (u) => ({
      x: Math.round(140 + u * 420),
      y: Math.round(220 + Math.sin(u * Math.PI * 2) * 50),
    })),
    { t: 1100, type: "caption", value: "Nothing is saved" },
    { t: 2000, type: "reset" },
  ]),
  "stylus-gestures": doc([
    { t: 0, type: "tool", value: "pen" },
    ...curve(160, 18, (u) => ({ x: Math.round(140 + u * 300), y: 200 })),
    { t: 900, type: "caption", value: "Two fingers undo" },
    { t: 1800, type: "reset" },
  ]),
};

copyFileSync(join(root, "src/landing/demo-scene.json"), join(sceneDir, "arch-overview.json"));

const stampLibrary = {
  version: 1,
  name: "stamps",
  camera: { x: 0, y: 0, scale: 1 },
  strokes: [],
  shapes: [
    stamp("server", "Server", 0, 24),
    stamp("cloud", "Cloud", 200, 24),
    stamp("cache", "Cache", 400, 24),
    stamp("postgres", "Postgres", 600, 24),
    stamp("stripe", "Stripe", 200, 220),
    stamp("queue", "Queue", 400, 220),
  ],
  connectors: [
    conn("server", "cloud"),
    conn("cloud", "cache"),
    conn("cache", "postgres"),
    conn("server", "queue"),
    conn("queue", "stripe"),
  ],
};

const providerLogos = {
  version: 1,
  name: "logos",
  camera: { x: 0, y: 0, scale: 1 },
  strokes: [],
  shapes: [
    stamp("aws", "AWS", 0, 40),
    stamp("azure", "Azure", 200, 40),
    stamp("redis", "Redis", 400, 40),
    stamp("postgres", "Postgres", 600, 40),
    stamp("stripe", "Stripe", 200, 230),
    stamp("gcp", "GCP", 400, 230),
  ],
  connectors: [conn("aws", "redis"), conn("azure", "postgres"), conn("gcp", "stripe")],
};

const componentMotion = {
  version: 1,
  name: "motion",
  camera: { x: 0, y: 0, scale: 1 },
  strokes: [],
  shapes: [
    stamp("server", "Server", 40, 40),
    stamp("queue", "Queue", 280, 40),
    stamp("cache", "Cache", 520, 40),
    stamp("postgres", "Database", 160, 230),
    stamp("gateway", "Gateway", 400, 230),
  ],
  connectors: [conn("gateway", "server"), conn("server", "queue"), conn("queue", "cache"), conn("server", "postgres")],
};

function stamp(kind, text, x, y) {
  return {
    id: `s-${kind}`,
    kind: "stamp",
    stamp: kind,
    stampStyle: "arch",
    x,
    y,
    w: 168,
    h: 156,
    color: "#f0ece4",
    size: 2.4,
    fill: "tint",
    text,
    bbox: [x, y, x + 168, y + 156],
  };
}

function conn(from, to) {
  return {
    id: `c-${from}-${to}`,
    fromId: `s-${from}`,
    toId: `s-${to}`,
    color: "#f0ece4",
    size: 2.2,
    route: "straight",
    endArrow: "arrow",
    startArrow: "none",
  };
}

writeFileSync(join(sceneDir, "stamp-library.json"), `${JSON.stringify(stampLibrary, null, 2)}\n`);
writeFileSync(join(sceneDir, "provider-logos.json"), `${JSON.stringify(providerLogos, null, 2)}\n`);
writeFileSync(join(sceneDir, "component-motion.json"), `${JSON.stringify(componentMotion, null, 2)}\n`);

for (const [slug, data] of Object.entries(traces)) {
  const json = `${JSON.stringify(data)}\n`;
  writeFileSync(join(outDir, `${slug}.json`), json);
  const strokeMs = data.events.findLast?.((e) => e.type === "pointerup")?.t ?? data.duration;
  console.log(`${slug.padEnd(22)} ${(json.length / 1024).toFixed(2)} KB  ${data.events.length} events  ~${strokeMs}ms`);
}
