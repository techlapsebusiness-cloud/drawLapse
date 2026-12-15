import type { CanvasDocument } from "./persist";
import { SCHEMA_VERSION } from "./migrate";
import { createShapeFromBox, refreshShapeBbox } from "./shapes";
import { ARCH_STAMP_H, ARCH_STAMP_W } from "./snap";
import { fitTextShape } from "./text";
import type { Connector, Shape, StampKind } from "./types";

const INK = "#f0ece4";
const ACCENT = "#6965db";
const SIZE = 2.4;
const GAP = 96;
const COL = ARCH_STAMP_W + GAP;
const ROW = ARCH_STAMP_H + GAP;
const E = 0;
const S = Math.PI / 2;
const W = Math.PI;
const N = -Math.PI / 2;

function must<T>(value: T | null, label: string): T {
  if (!value) throw new Error(`starter: missing ${label}`);
  return value;
}

function arch(id: string, stamp: StampKind, col: number, row: number): Shape {
  const x = col * COL;
  const y = row * ROW;
  const shape = must(
    createShapeFromBox("stamp", x, y, x + ARCH_STAMP_W, y + ARCH_STAMP_H, INK, SIZE, false, {
      stamp,
      stampStyle: "arch",
      fill: "tint",
      snap: false,
    }),
    id,
  );
  shape.id = id;
  refreshShapeBbox(shape);
  return shape;
}

function label(id: string, x: number, y: number, text: string, size = 5): Shape {
  const shape = must(createShapeFromBox("text", x, y, x + 280, y + 48, INK, size, false), id);
  if (shape.kind !== "text") throw new Error(`starter: ${id} is not text`);
  shape.id = id;
  shape.text = text;
  fitTextShape(shape, text);
  shape.x = x;
  shape.y = y;
  refreshShapeBbox(shape);
  return shape;
}

function hop(
  id: string,
  fromId: string,
  toId: string,
  fromFocus: number,
  toFocus: number,
  color = INK,
  route: "straight" | "curve" = "straight",
): Connector {
  return {
    id,
    fromId,
    toId,
    fromFocus,
    toFocus,
    color,
    size: 2.2,
    route,
    startArrow: "none",
    endArrow: "arrow",
  };
}

/** Quiet hero stack — Client → Gateway → Server → Postgres, Redis and Stripe below. */
export function buildStarterDocument(): CanvasDocument {
  const client = arch("s-client", "client", 0, 0);
  const gateway = arch("s-gateway", "gateway", 1, 0);
  const server = arch("s-server", "server", 2, 0);
  const postgres = arch("s-postgres", "postgres", 3, 0);
  const redis = arch("s-redis", "redis", 2, 1);
  const stripe = arch("s-stripe", "stripe", 3, 1);

  const title = label("t-title", 0, -72, "Checkout", 7);
  const play = label("t-play", 0, 2 * ROW + 8, "Play  —  watch the arrows move");
  const help = label("t-help", 3 * COL - 40, 2 * ROW + 8, "?  shortcuts");

  return {
    version: SCHEMA_VERSION,
    name: "Checkout",
    camera: { x: 0, y: 0, scale: 1 },
    strokes: [],
    shapes: [title, client, gateway, server, postgres, redis, stripe, play, help],
    connectors: [
      hop("c-client-gw", client.id, gateway.id, E, W),
      hop("c-gw-server", gateway.id, server.id, E, W),
      hop("c-server-pg", server.id, postgres.id, E, W),
      hop("c-server-redis", server.id, redis.id, S, N, ACCENT, "curve"),
      hop("c-server-stripe", server.id, stripe.id, E, N, ACCENT, "curve"),
    ],
  };
}

export function isLegacyStarter(shapes: readonly Shape[]): boolean {
  return shapes.some((shape) => shape.id === "n-tools" || shape.id === "s-cloudflare" || shape.id === "s-frame");
}
