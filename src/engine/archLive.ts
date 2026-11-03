import { archIconLayout } from "./archIcons";
import { isProviderLogo } from "./archLogos";
import { rotationOf } from "./geom";
import { quantizeHz } from "./loop";
import { shapeCenter } from "./shapes";
import { seedFromId } from "./theme";
import type { Shape, StampKind } from "./types";

function withAlpha(color: string, alpha: number): string {
  if (color.startsWith("#")) {
    let hex = color.slice(1);
    if (hex.length === 3) {
      hex = hex
        .split("")
        .map((c) => c + c)
        .join("");
    }
    if (hex.length >= 6) {
      const r = Number.parseInt(hex.slice(0, 2), 16);
      const g = Number.parseInt(hex.slice(2, 4), 16);
      const b = Number.parseInt(hex.slice(4, 6), 16);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
      }
    }
  }
  return color;
}

function phaseOf(id: string): number {
  return ((seedFromId(id) % 1000) / 1000) * Math.PI * 2;
}

/**
 * Shared time base in seconds. Rates are quantized where they are applied, not here, so
 * each animation's cycle count over the loop stays a whole number for any loop length.
 */
function clock(tMs: number, id: string, hz: number): number {
  return (tMs / 1000) * hz + phaseOf(id) / (Math.PI * 2);
}

function dot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha = 0.92,
): void {
  ctx.beginPath();
  ctx.fillStyle = withAlpha(color, alpha * 0.22);
  ctx.arc(x, y, r * 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.fillStyle = withAlpha(color, alpha);
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function drawArchLive(ctx: CanvasRenderingContext2D, shape: Shape, tMs: number): void {
  if (shape.kind !== "stamp" || shape.stampStyle !== "arch") return;
  const kind = shape.stamp ?? "server";
  const { cx, cy, s } = archIconLayout(shape);
  const color = shape.color;
  const c = shapeCenter(shape);
  ctx.save();
  const angle = rotationOf(shape);
  if (angle !== 0) {
    ctx.translate(c.x, c.y);
    ctx.rotate(angle);
    ctx.translate(-c.x, -c.y);
  }
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.6, shape.size * 0.4);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  drawKind(ctx, kind, cx, cy, s, color, tMs, shape.id);
  ctx.restore();
}

function drawKind(
  ctx: CanvasRenderingContext2D,
  kind: StampKind,
  cx: number,
  cy: number,
  s: number,
  color: string,
  tMs: number,
  id: string,
): void {
  const t = clock(tMs, id, 1);
  if (isProviderLogo(kind)) {
    drawProviderLive(ctx, kind, cx, cy, s, t);
    return;
  }
  switch (kind) {
    case "monitor":
      drawMonitor(ctx, cx, cy, s, color, t);
      break;
    case "db":
      drawDb(ctx, cx, cy, s, color, t);
      break;
    case "server":
      drawServer(ctx, cx, cy, s, color, t);
      break;
    case "workers":
      drawWorkers(ctx, cx, cy, s, color, t);
      break;
    case "function":
      drawFunction(ctx, cx, cy, s, color, t);
      break;
    case "cache":
      drawCache(ctx, cx, cy, s, color, t);
      break;
    case "queue":
      drawQueue(ctx, cx, cy, s, color, t);
      break;
    case "storage":
      drawStorage(ctx, cx, cy, s, color, t);
      break;
    case "eventBus":
      drawEventBus(ctx, cx, cy, s, color, t);
      break;
    case "cdn":
      drawCdn(ctx, cx, cy, s, color, t);
      break;
    case "gateway":
      drawGateway(ctx, cx, cy, s, color, t);
      break;
    case "loadBalancer":
      drawLoadBalancer(ctx, cx, cy, s, color, t);
      break;
    case "client":
      drawLaptopFlash(ctx, cx - s * 0.5, cy, s * 0.78, color, t);
      drawPhonePing(ctx, cx + s * 0.78, cy + s * 0.08, s * 0.48, color, t + 0.35);
      break;
    case "laptop":
      drawLaptopFlash(ctx, cx, cy, s, color, t);
      break;
    case "phone":
      drawPhonePing(ctx, cx, cy, s, color, t);
      break;
    case "cloud":
      drawCloud(ctx, cx, cy, s, color, t);
      break;
    case "auth":
      drawAuth(ctx, cx, cy, s, color, t);
      break;
    case "users":
    case "person":
      drawUsers(ctx, cx, cy, s, color, t, kind === "users");
      break;
    case "cart":
      drawCart(ctx, cx, cy, s, color, t);
      break;
    case "payment":
      drawPayment(ctx, cx, cy, s, color, t);
      break;
    case "inventory":
      drawInventory(ctx, cx, cy, s, color, t);
      break;
    default:
      break;
  }
}

/** Per-animation rate, snapped to whole cycles while an export loop is active. */
function rate(hz: number): number {
  return quantizeHz(hz);
}

function frac(t: number, hz = 1): number {
  return ((t * rate(hz)) % 1 + 1) % 1;
}

function quad(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  u: number,
): { x: number; y: number } {
  const o = 1 - u;
  return {
    x: o * o * x0 + 2 * o * u * x1 + u * u * x2,
    y: o * o * y0 + 2 * o * u * y1 + u * u * y2,
  };
}

function drawProviderLive(
  ctx: CanvasRenderingContext2D,
  kind: StampKind,
  cx: number,
  cy: number,
  s: number,
  t: number,
): void {
  switch (kind) {
    case "aws":
      travelSmile(ctx, cx, cy, s, t, 0.42, 1.05, "#FF9900");
      cubeFlash(ctx, cx, cy - s * 0.22, s * 0.48, t, "#FFB84D");
      break;
    case "azure":
      paneCycle(ctx, cx, cy, s, t, -0.22, ["#50E6FF", "#3CCBF4", "#0078D4", "#005A9E"]);
      break;
    case "gcp":
      gcpPulse(ctx, cx, cy, s, t);
      break;
    case "cloudflare":
      travelSmile(ctx, cx, cy, s, t, 0.38, 0.08, "#FAAD3F");
      break;
    case "oracleCloud":
    case "oracleDb":
      oracleSweep(ctx, cx, cy, s, t);
      break;
    case "digitalOcean":
      dropletShine(ctx, cx, cy, s, t, "#7EC8FF");
      break;
    case "alibaba":
      travelSmile(ctx, cx, cy, s, t, 0.55, 1.05, "#FF6A00");
      break;
    case "s3":
      cubeFlash(ctx, cx, cy - s * 0.08, s * 0.55, t, "#F4A15A");
      break;
    case "kafka":
      kafkaShuffle(ctx, cx, cy, s, t);
      break;
    case "fcm":
      boltFlash(ctx, cx, cy, s, t, "#FFE082");
      break;
    case "redis":
      redisBounce(ctx, cx, cy, s, t);
      break;
    case "memcached":
      letterFlash(ctx, cx, cy, s, t, "#9BE7C4");
      break;
    case "elasticache":
      keySpark(ctx, cx, cy, s, t, "#F4B6F7");
      break;
    case "hazelcast":
      hexTips(ctx, cx, cy, s, t, "#FFD0B0");
      break;
    case "keydb":
      keySpark(ctx, cx, cy, s, t, "#FF8A8A");
      break;
    case "postgres":
      blink(ctx, cx - s * 0.22, cy - s * 0.08, s * 0.07, t);
      blink(ctx, cx + s * 0.22, cy - s * 0.08, s * 0.07, t + 0.08);
      break;
    case "mysql":
      blink(ctx, cx + s * 0.42, cy - s * 0.08, s * 0.08, t);
      break;
    case "mongodb":
      leafShine(ctx, cx, cy, s, t);
      break;
    case "dynamodb":
      boltFlash(ctx, cx, cy, s, t, "#9FA8FF");
      break;
    case "cassandra":
      blink(ctx, cx, cy, s * 0.1, t, "#7FDBFF");
      break;
    case "sqlite":
      lineType(ctx, cx, cy, s, t, "#7FB3C8");
      break;
    case "sqlserver":
      paneCycle(ctx, cx, cy, s, t, 0, ["#F25022", "#7FBA00", "#00A4EF", "#FFB900"]);
      break;
    case "snowflake":
      flakeSpin(ctx, cx, cy, s, t);
      break;
    case "bigquery":
      searchSweep(ctx, cx, cy, s, t);
      break;
    case "cosmosdb":
      orbitDot(ctx, cx, cy, s, s * 0.38, 0.45, t, "#50E6FF");
      break;
    case "elasticsearch":
      elasticWave(ctx, cx, cy, s, t);
      break;
    case "neo4j":
      graphHop(ctx, cx, cy, s, t);
      break;
    case "stripe":
      stripeFlow(ctx, cx, cy, s, t);
      break;
    case "paypal":
      paypalShine(ctx, cx, cy, s, t);
      break;
    case "razorpay":
      boltFlash(ctx, cx, cy, s, t, "#3395FF");
      break;
    case "square":
      squarePulse(ctx, cx, cy, s, t);
      break;
    case "applePay":
      shineSlash(ctx, cx, cy, s, t, "#fff");
      break;
    case "googlePay":
      gpaySpin(ctx, cx, cy, s, t);
      break;
    case "adyen":
      chevronHop(ctx, cx, cy, s, t);
      break;
    case "visa":
      visaSweep(ctx, cx, cy, s, t);
      break;
    case "mastercard":
      cardOverlap(ctx, cx, cy, s, t);
      break;
    case "amazonPay":
      travelSmile(ctx, cx, cy, s, t, 0.55, 0.9, "#FF9900");
      break;
    case "upi":
      qrScan(ctx, cx, cy, s, t);
      break;
    default:
      break;
  }
}

function travelSmile(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  t: number,
  yOff: number,
  lift: number,
  color: string,
): void {
  const u = frac(t, 0.7);
  const p = quad(cx - s * 0.95, cy + s * yOff, cx, cy + s * lift, cx + s * 0.95, cy + s * yOff, u);
  dot(ctx, p.x, p.y, Math.max(2, s * 0.12), color);
}

function cubeFlash(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  sc: number,
  t: number,
  color: string,
): void {
  const u = (Math.sin(t * Math.PI * 2 * rate(0.9)) + 1) / 2;
  if (u < 0.55) return;
  ctx.beginPath();
  ctx.fillStyle = withAlpha(color, (u - 0.55) * 1.4);
  ctx.moveTo(cx, cy - sc);
  ctx.lineTo(cx + sc * 0.86, cy - sc * 0.5);
  ctx.lineTo(cx, cy);
  ctx.lineTo(cx - sc * 0.86, cy - sc * 0.5);
  ctx.closePath();
  ctx.fill();
}

function kafkaShuffle(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, t: number): void {
  const u = frac(t, 0.85);
  const x = cx - s * 0.7 + u * s * 1.4;
  dot(ctx, x, cy, Math.max(2, s * 0.14), "#E44D26");
}

function paneCycle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  t: number,
  rot: number,
  colors: string[],
): void {
  const cells = [
    [-0.42, -0.42],
    [0.42, -0.42],
    [-0.42, 0.42],
    [0.42, 0.42],
  ] as const;
  const active = Math.floor(frac(t, 1.1) * cells.length);
  const cell = cells[active];
  const color = colors[active];
  if (!cell || !color) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.fillStyle = withAlpha("#fff", 0.42);
  ctx.fillRect(s * cell[0] - s * 0.3, s * cell[1] - s * 0.3, s * 0.6, s * 0.6);
  ctx.restore();
}

function gcpPulse(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, t: number): void {
  const parts: [number, string][] = [
    [-Math.PI / 2, "#EA4335"],
    [Math.PI * 0.15, "#FBBC05"],
    [Math.PI * 0.85, "#34A853"],
  ];
  const active = Math.floor(frac(t, 0.9) * parts.length);
  const part = parts[active];
  if (!part) return;
  const [a, color] = part;
  dot(ctx, cx + Math.cos(a) * s * 0.32, cy + Math.sin(a) * s * 0.32, Math.max(2.2, s * 0.14), color);
}

function oracleSweep(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, t: number): void {
  const u = frac(t, 0.65);
  const x = cx - s * 0.62 + u * s * 1.24;
  ctx.beginPath();
  ctx.fillStyle = withAlpha("#C74634", 0.85);
  ctx.fillRect(x - s * 0.08, cy - s * 0.14, s * 0.16, s * 0.28);
}

function dropletShine(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  t: number,
  color: string,
): void {
  const u = frac(t, 0.55);
  dot(ctx, cx + s * 0.12, cy - s * 0.7 + u * s * 1.4, Math.max(2, s * 0.11), color, 1 - u * 0.35);
}

function redisBounce(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, t: number): void {
  const top = frac(t, 1.05) < 0.5;
  const oy = top ? -s * 0.22 : s * 0.28;
  ctx.beginPath();
  ctx.fillStyle = withAlpha("#FFD2CF", 0.45);
  ctx.moveTo(cx, cy + oy - s * 0.38);
  ctx.lineTo(cx + s * 0.36, cy + oy - s * 0.18);
  ctx.lineTo(cx, cy + oy);
  ctx.lineTo(cx - s * 0.36, cy + oy - s * 0.18);
  ctx.closePath();
  ctx.fill();
}

function letterFlash(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  t: number,
  color: string,
): void {
  const u = (Math.sin(t * Math.PI * 2 * rate(1.2)) + 1) / 2;
  ctx.beginPath();
  ctx.strokeStyle = withAlpha(color, 0.25 + u * 0.55);
  ctx.lineWidth = Math.max(2, s * 0.12);
  ctx.moveTo(cx - s * 0.28, cy + s * 0.32);
  ctx.lineTo(cx, cy - s * 0.38);
  ctx.lineTo(cx + s * 0.28, cy + s * 0.32);
  ctx.stroke();
}

function keySpark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  t: number,
  color: string,
): void {
  const u = frac(t, 0.8);
  dot(ctx, cx - s * 0.3 + u * s * 1.15, cy, Math.max(2, s * 0.1), color);
}

function hexTips(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  t: number,
  color: string,
): void {
  const i = Math.floor(frac(t, 0.85) * 6);
  const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
  dot(ctx, cx + Math.cos(a) * s * 0.82, cy + Math.sin(a) * s * 0.82, Math.max(2, s * 0.1), color);
}

function blink(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  t: number,
  color = "#fff",
): void {
  if (Math.sin(t * Math.PI * 2 * rate(1.6)) < 0.35) return;
  dot(ctx, x, y, r, color, 0.95);
}

function leafShine(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, t: number): void {
  const u = frac(t, 0.7);
  dot(ctx, cx, cy - s * 0.7 + u * s * 1.45, Math.max(2, s * 0.1), "#C8F0C4", 1 - u * 0.3);
}

function boltFlash(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  t: number,
  color: string,
): void {
  const u = frac(t, 1.15);
  if (u > 0.28) return;
  ctx.beginPath();
  ctx.strokeStyle = withAlpha(color, 1 - u * 3);
  ctx.lineWidth = Math.max(2, s * 0.12);
  ctx.moveTo(cx - s * 0.12, cy - s * 0.7);
  ctx.lineTo(cx + s * 0.18, cy);
  ctx.lineTo(cx - s * 0.08, cy);
  ctx.lineTo(cx + s * 0.16, cy + s * 0.7);
  ctx.stroke();
}

function lineType(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  t: number,
  color: string,
): void {
  const rows = [-0.45, -0.1, 0.25];
  const active = Math.floor(frac(t, 0.7) * rows.length);
  const y = rows[active];
  if (y === undefined) return;
  const u = frac(t, 0.7) * rows.length - active;
  ctx.beginPath();
  ctx.strokeStyle = withAlpha(color, 0.9);
  ctx.moveTo(cx - s * 0.42, cy + s * y);
  ctx.lineTo(cx - s * 0.42 + s * 0.75 * u, cy + s * y);
  ctx.stroke();
}

function flakeSpin(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, t: number): void {
  const i = Math.floor(frac(t, 0.7) * 6);
  const a = (i / 6) * Math.PI * 2;
  dot(ctx, cx + Math.cos(a) * s * 0.78, cy + Math.sin(a) * s * 0.78, Math.max(2, s * 0.1), "#7FE0FF");
}

function searchSweep(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, t: number): void {
  const a = t * Math.PI * 2 * rate(0.55);
  dot(
    ctx,
    cx - s * 0.15 + Math.cos(a) * s * 0.4,
    cy - s * 0.15 + Math.sin(a) * s * 0.4,
    Math.max(2, s * 0.1),
    "#fff",
  );
}

function orbitDot(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number,
  t: number,
  color: string,
): void {
  const a = t * Math.PI * 2 * rate(0.5);
  const x = Math.cos(a) * rx;
  const y = Math.sin(a) * ry;
  const cs = Math.cos(rot);
  const sn = Math.sin(rot);
  dot(ctx, cx + x * cs - y * sn, cy + x * sn + y * cs, Math.max(2, rx * 0.08), color);
}

function elasticWave(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, t: number): void {
  const u = (Math.sin(t * Math.PI * 2 * rate(1.1)) + 1) / 2;
  ctx.beginPath();
  ctx.strokeStyle = withAlpha("#1D1D1D", 0.35 + u * 0.5);
  ctx.lineWidth = Math.max(2, s * 0.1);
  ctx.moveTo(cx - s * 0.4, cy - s * 0.12);
  ctx.quadraticCurveTo(cx, cy - s * (0.4 + u * 0.22), cx + s * 0.4, cy - s * 0.12);
  ctx.stroke();
}

function graphHop(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, t: number): void {
  const nodes = [
    [cx, cy - s * 0.55],
    [cx, cy + s * 0.05],
    [cx - s * 0.7, cy + s * 0.45],
    [cx, cy + s * 0.05],
    [cx + s * 0.7, cy + s * 0.45],
  ] as const;
  const i = Math.floor(frac(t, 0.75) * (nodes.length - 1));
  const u = frac(t, 0.75) * (nodes.length - 1) - i;
  const a = nodes[i];
  const b = nodes[i + 1];
  if (!a || !b) return;
  dot(ctx, a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, Math.max(2, s * 0.1), "#7EC8FF");
}

function stripeFlow(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, t: number): void {
  const u = frac(t, 0.7);
  const p = quad(cx - s * 0.28, cy - s * 0.28, cx + s * 0.28, cy - s * 0.05, cx - s * 0.05, cy + s * 0.28, u);
  dot(ctx, p.x, p.y, Math.max(2, s * 0.1), "#fff");
}

function paypalShine(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, t: number): void {
  const u = frac(t, 0.65);
  dot(ctx, cx - s * 0.18 + u * s * 0.45, cy - s * 0.35 + u * s * 0.85, Math.max(2, s * 0.1), "#7ED4FF");
}

function squarePulse(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, t: number): void {
  const u = (Math.sin(t * Math.PI * 2 * rate(0.9)) + 1) / 2;
  const pad = s * (0.28 - u * 0.06);
  ctx.beginPath();
  ctx.strokeStyle = withAlpha("#fff", 0.35 + u * 0.5);
  ctx.lineWidth = Math.max(1.8, s * 0.1);
  ctx.strokeRect(cx - pad, cy - pad, pad * 2, pad * 2);
}

function shineSlash(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  t: number,
  color: string,
): void {
  const u = frac(t, 0.55);
  ctx.beginPath();
  ctx.strokeStyle = withAlpha(color, 0.7 * (1 - Math.abs(u - 0.5) * 2));
  ctx.lineWidth = Math.max(2, s * 0.1);
  const x = cx - s * 0.45 + u * s * 0.9;
  ctx.moveTo(x, cy - s * 0.55);
  ctx.lineTo(x + s * 0.22, cy + s * 0.5);
  ctx.stroke();
}

function gpaySpin(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, t: number): void {
  const colors = ["#EA4335", "#FBBC05", "#34A853", "#4285F4"];
  const i = Math.floor(frac(t, 0.8) * 4);
  const a = -Math.PI / 2 + (i * Math.PI) / 2 + Math.PI / 4;
  const color = colors[i] ?? "#fff";
  dot(ctx, cx + Math.cos(a) * s * 0.58, cy + Math.sin(a) * s * 0.58, Math.max(2.2, s * 0.12), color);
}

function chevronHop(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, t: number): void {
  const u = (Math.sin(t * Math.PI * 2 * rate(1.1)) + 1) / 2;
  ctx.beginPath();
  ctx.strokeStyle = withAlpha("#fff", 0.45 + u * 0.5);
  ctx.lineWidth = Math.max(2, s * 0.12);
  ctx.moveTo(cx - s * 0.28, cy + s * 0.18 - u * s * 0.12);
  ctx.lineTo(cx, cy - s * 0.32 - u * s * 0.12);
  ctx.lineTo(cx + s * 0.28, cy + s * 0.18 - u * s * 0.12);
  ctx.stroke();
}

function visaSweep(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, t: number): void {
  const u = frac(t, 0.7);
  shineSlash(ctx, cx, cy, s * 0.85, t, "#F7B600");
  dot(ctx, cx - s * 0.5 + u * s, cy, Math.max(2, s * 0.1), "#F7B600", 0.7);
}

function cardOverlap(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, t: number): void {
  const left = frac(t, 0.9) < 0.5;
  const x = cx + (left ? -s * 0.38 : s * 0.38);
  ctx.beginPath();
  ctx.fillStyle = withAlpha("#fff", 0.22);
  ctx.arc(x, cy, s * 0.42, 0, Math.PI * 2);
  ctx.fill();
}

function qrScan(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, t: number): void {
  const u = frac(t, 0.9);
  ctx.beginPath();
  ctx.strokeStyle = withAlpha("#E97B0E", 0.9);
  ctx.lineWidth = Math.max(1.8, s * 0.08);
  ctx.moveTo(cx - s * 0.72, cy - s * 0.72 + s * 1.44 * u);
  ctx.lineTo(cx + s * 0.72, cy - s * 0.72 + s * 1.44 * u);
  ctx.stroke();
}

function drawMonitor(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
): void {
  const pts: { x: number; y: number }[] = [];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    // Second term was 3.1 rad/s; expressed in cycles so it quantizes with everything else.
    const wave =
      Math.sin(t * Math.PI * 2 * rate(0.7) + u * 4.2) * 0.22 +
      Math.sin(t * Math.PI * 2 * rate(3.1 / (Math.PI * 2)) + u * 7) * 0.1;
    pts.push({
      x: cx - s + u * s * 2,
      y: cy + s * 0.08 - wave * s,
    });
  }
  ctx.beginPath();
  ctx.strokeStyle = withAlpha(color, 0.9);
  ctx.lineWidth = Math.max(1.8, s * 0.1);
  const first = pts[0];
  if (!first) return;
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    if (p) ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  const tip = pts[pts.length - 1];
  if (tip) dot(ctx, tip.x, tip.y, Math.max(1.8, s * 0.1), color);
}

function drawDb(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
): void {
  const u = (Math.sin(t * Math.PI * 2 * rate(0.55)) + 1) / 2;
  const y = cy - s * 0.55 + u * s * 1.1;
  ctx.beginPath();
  ctx.strokeStyle = withAlpha(color, 0.85);
  ctx.ellipse(cx, y, s * 0.92, s * 0.22, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawServer(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
): void {
  const active = Math.floor(((t * rate(1.4)) % 1) * 3);
  for (let i = 0; i < 3; i++) {
    const dy = [-0.7, 0, 0.7][i] ?? 0;
    const on = i === active;
    ctx.beginPath();
    ctx.fillStyle = withAlpha(color, on ? 0.95 : 0.2);
    ctx.arc(cx - s * 0.62, cy + s * dy, s * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWorkers(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
): void {
  const a = t * Math.PI * 2 * rate(0.55);
  for (const off of [0, Math.PI]) {
    dot(ctx, cx + Math.cos(a + off) * s * 1.05, cy + Math.sin(a + off) * s * 1.05, Math.max(2, s * 0.12), color);
  }
}

function drawFunction(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
): void {
  const u = ((t * rate(0.7)) % 1 + 1) % 1;
  const x = cx - s * 0.35 + u * s * 0.55;
  const y = cy - s + u * s * 2;
  dot(ctx, x, y, Math.max(2, s * 0.12), color);
}

function drawCache(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
): void {
  const active = Math.floor(((t * rate(1.1)) % 1) * 3);
  for (let i = 0; i < 3; i++) {
    const dy = [-0.65, 0, 0.65][i] ?? 0;
    if (i !== active) continue;
    ctx.beginPath();
    ctx.fillStyle = withAlpha(color, 0.35);
    ctx.moveTo(cx - s * 0.95, cy + s * dy + s * 0.12);
    ctx.lineTo(cx - s * 0.45, cy + s * dy - s * 0.28);
    ctx.lineTo(cx + s * 0.95, cy + s * dy - s * 0.28);
    ctx.lineTo(cx + s * 0.45, cy + s * dy + s * 0.12);
    ctx.closePath();
    ctx.fill();
  }
}

function drawQueue(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
): void {
  const u = ((t * rate(0.65)) % 1 + 1) % 1;
  const x = cx - s * 0.7 + u * s * 1.4;
  roundedDot(ctx, x, cy, s * 0.2, s * 0.42, color);
}

function roundedDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.beginPath();
  ctx.fillStyle = withAlpha(color, 0.8);
  ctx.rect(x - w / 2, y - h / 2, w, h);
  ctx.fill();
}

function drawStorage(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
): void {
  const u = (Math.sin(t * Math.PI * 2 * rate(0.4)) + 1) / 2;
  const h = s * 0.2 + u * s * 0.55;
  ctx.beginPath();
  ctx.fillStyle = withAlpha(color, 0.4);
  ctx.rect(cx - s * 0.75, cy + s * 0.82 - h, s * 1.1, h);
  ctx.fill();
}

function drawEventBus(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
): void {
  const nodes = [
    [cx, cy],
    [cx - s * 0.85, cy],
    [cx + s * 0.85, cy],
    [cx, cy - s * 0.75],
    [cx, cy + s * 0.75],
  ] as const;
  const active = Math.floor(((t * rate(1.2)) % 1) * nodes.length);
  const cur = nodes[active];
  const next = nodes[(active + 1) % nodes.length];
  if (cur && next) {
    const u = ((t * rate(1.2)) % 1) * nodes.length - active;
    dot(ctx, cur[0] + (next[0] - cur[0]) * u, cur[1] + (next[1] - cur[1]) * u, Math.max(2, s * 0.12), color);
  }
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (!n) continue;
    ctx.beginPath();
    ctx.fillStyle = withAlpha(color, i === active ? 0.95 : 0.2);
    ctx.arc(n[0], n[1], s * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCdn(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
): void {
  const a = t * Math.PI * 2 * rate(0.45);
  for (const off of [0, Math.PI]) {
    dot(ctx, cx + Math.cos(a + off) * s * 0.95, cy + Math.sin(a + off) * s * 0.55, Math.max(2, s * 0.11), color);
  }
}

function drawGateway(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
): void {
  const angles = [-2.2, -0.7, 0.7, 2.2];
  const u = ((t * rate(0.8)) % 1 + 1) % 1;
  const spoke = Math.floor(((t * rate(0.8)) % 1) * angles.length);
  const a = angles[spoke] ?? 0;
  const inward = u < 0.5;
  const p = inward ? u * 2 : (u - 0.5) * 2;
  const r = inward ? s * 0.85 * (1 - p) : s * 0.32 + p * s * 0.53;
  dot(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.max(2, s * 0.11), color);
}

function drawLoadBalancer(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
): void {
  const leaves = [-0.85, 0, 0.85];
  const cycle = ((t * rate(0.7)) % 1 + 1) % 1;
  const leaf = Math.floor(cycle * 3);
  const u = cycle * 3 - leaf;
  const dx = leaves[leaf] ?? 0;
  const x0 = cx;
  const y0 = cy - s * 0.72;
  const x1 = cx + s * dx;
  const y1 = cy + s * 0.62;
  dot(ctx, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, Math.max(2, s * 0.11), color);
}

function drawLaptopFlash(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
): void {
  const flash = Math.sin(t * Math.PI * 2 * rate(0.9)) > 0.55;
  if (!flash) return;
  ctx.beginPath();
  ctx.fillStyle = withAlpha(color, 0.28);
  ctx.rect(cx - s * 0.72, cy - s * 0.62, s * 1.44, s * 0.82);
  ctx.fill();
}

function drawPhonePing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
): void {
  const u = ((t * rate(0.75)) % 1 + 1) % 1;
  const r = s * 0.25 + u * s * 0.7;
  ctx.beginPath();
  ctx.strokeStyle = withAlpha(color, 0.7 * (1 - u));
  ctx.arc(cx, cy - s * 0.85, r, 0, Math.PI * 2);
  ctx.stroke();
}

function drawCloud(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
): void {
  for (const [off, amp] of [
    [0, 0.55],
    [0.5, -0.4],
  ] as const) {
    const u = ((t * rate(0.35) + off) % 1 + 1) % 1;
    dot(ctx, cx - s * 0.7 + u * s * 1.4, cy + Math.sin(u * Math.PI) * s * amp * 0.25, Math.max(2.2, s * 0.13), color, 0.7);
  }
}

function drawAuth(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
): void {
  const tick = Math.sin(t * Math.PI * 2 * rate(0.8)) * 0.08;
  ctx.save();
  ctx.translate(cx, cy + s * 0.2);
  ctx.rotate(tick);
  ctx.translate(-cx, -(cy + s * 0.2));
  ctx.beginPath();
  ctx.strokeStyle = withAlpha(color, 0.85);
  ctx.arc(cx, cy + s * 0.38, s * 0.16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  const blink = Math.sin(t * Math.PI * 2 * rate(1.4)) > 0.35;
  if (blink) {
    ctx.beginPath();
    ctx.fillStyle = withAlpha(color, 0.9);
    ctx.arc(cx, cy + s * 0.38, s * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawUsers(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
  pair: boolean,
): void {
  const heads = pair
    ? [
        [cx - s * 0.42, cy - s * 0.55 * 0.78],
        [cx + s * 0.48, cy - s * 0.55 * 0.68 + s * 0.08],
      ]
    : [[cx, cy - s * 0.55]];
  const u = (Math.sin(t * Math.PI * 2 * rate(0.9)) + 1) / 2;
  for (const head of heads) {
    const hx = head[0];
    const hy = head[1];
    if (hx === undefined || hy === undefined) continue;
    ctx.beginPath();
    ctx.fillStyle = withAlpha(color, 0.25 + u * 0.65);
    ctx.arc(hx + s * 0.42, hy - s * 0.12, s * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
): void {
  const u = ((t * rate(0.7)) % 1 + 1) % 1;
  const x = cx + s * 0.15;
  const y0 = cy - s * 0.85;
  const y1 = cy + s * 0.05;
  dot(ctx, x, y0 + (y1 - y0) * u, Math.max(2.2, s * 0.13), color, 1 - u * 0.25);
}

function drawPayment(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
): void {
  const u = ((t * rate(0.8)) % 1 + 1) % 1;
  const x = cx - s * 0.95 + u * s * 1.9;
  ctx.beginPath();
  ctx.strokeStyle = withAlpha(color, 0.85);
  ctx.moveTo(x, cy - s * 0.45);
  ctx.lineTo(x + s * 0.25, cy + s * 0.4);
  ctx.stroke();
}

function drawInventory(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  t: number,
): void {
  const corners = [
    [cx, cy - s],
    [cx + s, cy - s * 0.42],
    [cx + s, cy + s * 0.42],
    [cx, cy + s],
    [cx - s, cy + s * 0.42],
    [cx - s, cy - s * 0.42],
  ] as const;
  const i = Math.floor(((t * rate(0.85)) % 1) * corners.length);
  const p = corners[i];
  if (p) dot(ctx, p[0], p[1], Math.max(2, s * 0.11), color);
}
