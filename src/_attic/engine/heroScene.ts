import type { CanvasDocument } from "./persist";
import { SCHEMA_VERSION } from "./migrate";
import { createShapeFromBox, refreshShapeBbox } from "./shapes";
import { ARCH_STAMP_H, ARCH_STAMP_W } from "./snap";
import type { Connector, ConnectorRoute, Shape, StampKind } from "./types";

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
  if (!value) throw new Error(`hero scene: missing ${label}`);
  return value;
}

function arch(id: string, stamp: StampKind, col: number, row: number, text: string): Shape {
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
  shape.text = text;
  refreshShapeBbox(shape);
  return shape;
}

function hop(
  id: string,
  fromId: string,
  toId: string,
  fromFocus: number,
  toFocus: number,
  opts?: { color?: string; route?: ConnectorRoute },
): Connector {
  return {
    id,
    fromId,
    toId,
    fromFocus,
    toFocus,
    color: opts?.color ?? INK,
    size: 2.2,
    route: opts?.route ?? "straight",
    startArrow: "none",
    endArrow: "arrow",
  };
}

export const HERO_FOCUS_DESKTOP = {
  shapes: ["s-phone", "s-lb", "s-chat", "s-router", "s-kafka", "s-cass", "s-notify", "s-fcm"],
  connectors: [
    "c-phone-lb",
    "c-lb-chat",
    "c-chat-router",
    "c-router-kafka",
    "c-kafka-cass",
    "c-kafka-notify",
    "c-notify-fcm",
  ],
} as const;

export const HERO_FOCUS_MOBILE = {
  shapes: ["s-phone", "s-chat", "s-kafka", "s-cass"],
  connectors: ["c-phone-chat", "c-chat-kafka", "c-kafka-cass"],
} as const;

/** Six-column architecture diagram. Spine is row 1. */
export function buildDesktopHeroDocument(): CanvasDocument {
  const web = arch("s-web", "client", 0, 0, "Web client");
  const phone = arch("s-phone", "phone", 0, 1, "Phone client");
  const desktop = arch("s-desktop", "laptop", 0, 2, "Desktop client");

  const cdn = arch("s-cdn", "cloudflare", 1, 0, "Cloudflare CDN");
  const lb = arch("s-lb", "loadBalancer", 1, 1, "Load balancer");

  const auth = arch("s-auth", "auth", 2, 0, "Auth service");
  const chat = arch("s-chat", "gateway", 2, 1, "Chat gateway");
  const keys = arch("s-keys", "function", 2, 2, "Key service");

  const presence = arch("s-presence", "users", 3, 0, "Presence");
  const router = arch("s-router", "eventBus", 3, 1, "Message router");
  const fanout = arch("s-fanout", "users", 3, 2, "Group fan-out");
  const upload = arch("s-upload", "storage", 3, 3, "Media upload");

  const workers = arch("s-workers", "workers", 4, 0, "Media workers");
  const kafka = arch("s-kafka", "kafka", 4, 1, "Kafka queue");
  const notify = arch("s-notify", "monitor", 4, 2, "Notifications");

  const redis = arch("s-redis", "redis", 5, 0, "Redis cache");
  const cass = arch("s-cass", "cassandra", 5, 1, "Cassandra");
  const fcm = arch("s-fcm", "fcm", 5, 2, "FCM / APNs");
  const postgres = arch("s-postgres", "postgres", 5, 3, "Postgres");
  const s3 = arch("s-s3", "s3", 5, 4, "S3 media store");

  return {
    version: SCHEMA_VERSION,
    name: "hero",
    camera: { x: 0, y: 0, scale: 1 },
    strokes: [],
    shapes: [
      web,
      phone,
      desktop,
      cdn,
      lb,
      auth,
      chat,
      keys,
      presence,
      router,
      fanout,
      upload,
      workers,
      kafka,
      notify,
      redis,
      cass,
      fcm,
      postgres,
      s3,
    ],
    connectors: [
      hop("c-phone-lb", phone.id, lb.id, E, W),
      hop("c-web-lb", web.id, lb.id, E, N, { route: "curve" }),
      hop("c-desktop-lb", desktop.id, lb.id, E, S, { route: "curve" }),
      hop("c-lb-chat", lb.id, chat.id, E, W),
      hop("c-chat-router", chat.id, router.id, E, W),
      hop("c-chat-auth", chat.id, auth.id, N, S, { route: "curve" }),
      hop("c-chat-keys", chat.id, keys.id, S, N, { route: "curve" }),
      hop("c-router-kafka", router.id, kafka.id, E, W),
      hop("c-router-presence", router.id, presence.id, N, S),
      hop("c-router-fanout", router.id, fanout.id, S, N),
      hop("c-router-upload", router.id, upload.id, S, N, { route: "curve" }),
      hop("c-kafka-cass", kafka.id, cass.id, E, W),
      hop("c-kafka-notify", kafka.id, notify.id, S, N, { color: ACCENT }),
      hop("c-notify-fcm", notify.id, fcm.id, E, W, { color: ACCENT }),
      hop("c-upload-workers", upload.id, workers.id, N, S, { route: "curve" }),
      hop("c-workers-s3", workers.id, s3.id, E, N, { route: "curve" }),
      hop("c-s3-cdn", s3.id, cdn.id, W, E, { route: "curve" }),
      hop("c-cass-pg", cass.id, postgres.id, S, N),
      hop("c-presence-redis", presence.id, redis.id, E, W),
      hop("c-lb-cdn", lb.id, cdn.id, N, S, { route: "curve" }),
    ],
  };
}

/** Four/five stamps for the 390px hero. Same lit-path treatment. */
export function buildMobileHeroDocument(): CanvasDocument {
  const phone = arch("s-phone", "phone", 0, 1, "Phone client");
  const chat = arch("s-chat", "gateway", 1, 1, "Chat gateway");
  const kafka = arch("s-kafka", "kafka", 2, 1, "Kafka queue");
  const cass = arch("s-cass", "cassandra", 3, 1, "Cassandra");
  const redis = arch("s-redis", "redis", 2, 0, "Redis cache");

  return {
    version: SCHEMA_VERSION,
    name: "hero-mobile",
    camera: { x: 0, y: 0, scale: 1 },
    strokes: [],
    shapes: [phone, chat, kafka, cass, redis],
    connectors: [
      hop("c-phone-chat", phone.id, chat.id, E, W),
      hop("c-chat-kafka", chat.id, kafka.id, E, W),
      hop("c-kafka-cass", kafka.id, cass.id, E, W),
      hop("c-kafka-redis", kafka.id, redis.id, N, S, { route: "curve" }),
    ],
  };
}
