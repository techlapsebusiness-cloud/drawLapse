import type { IconName } from "../assets/icons/icons";
import { COMPONENTS } from "../data/components";
import { GRID } from "./select";
import { KINDS, NODE_H, NODE_W, type Kind } from "./scene";

/** The eleven Basic shapes. Plain box draws no icon. */
export type BasicShape = {
  id: string;
  title: string;
  icon: IconName | null;
};

export const BASIC_SHAPES: readonly BasicShape[] = [
  { id: "plain", title: "Plain box", icon: null },
  { id: "box", title: "Box", icon: "rect" },
  { id: "circle", title: "Circle", icon: "circle" },
  { id: "diamond", title: "Diamond", icon: "diamond" },
  { id: "actor", title: "Actor", icon: "actor" },
  { id: "server", title: "Server", icon: "server" },
  { id: "cloud", title: "Cloud", icon: "cloud" },
  { id: "component", title: "Component", icon: "component" },
  { id: "service", title: "Service", icon: "service" },
  { id: "network", title: "Network", icon: "network" },
  { id: "layer", title: "Layer", icon: "layer" },
];

/** A chip the panel can place. `id` is unique across kinds. */
export type Placeable = {
  id: string;
  kind: Kind;
  title: string;
  icon: string | null;
};

export const KIND_LABEL: Record<Kind, string> = {
  basic: "Basic",
  client: "Clients",
  edge: "Edge",
  compute: "Compute",
  data: "Data",
  cache: "Caching",
  msg: "Messaging",
};

const CLIENT = new Set(["client", "laptop", "phone", "users"]);
const EDGE = new Set([
  "cdn",
  "gateway",
  "loadBalancer",
  "cloudflare",
  "payment",
  "stripe",
  "paypal",
  "razorpay",
  "square",
  "applePay",
  "googlePay",
  "adyen",
  "visa",
  "mastercard",
  "amazonPay",
  "upi",
]);
const MSG = new Set(["queue", "kafka", "eventBus", "fcm"]);

function kindOf(icon: string, group: string): Kind {
  if (CLIENT.has(icon)) return "client";
  if (EDGE.has(icon)) return "edge";
  if (MSG.has(icon)) return "msg";
  if (group === "database") return "data";
  if (group === "cache") return "cache";
  return "compute";
}

const LIBRARY: Record<Kind, readonly Placeable[]> = {
  basic: BASIC_SHAPES.map((shape) => ({ id: `basic:${shape.id}`, kind: "basic", title: shape.title, icon: shape.icon })),
  client: [],
  edge: [],
  compute: [],
  data: [],
  cache: [],
  msg: [],
};

for (const component of COMPONENTS) {
  const kind = kindOf(component.icon, component.group);
  LIBRARY[kind] = [
    ...LIBRARY[kind],
    { id: `${kind}:${component.icon}`, kind, title: component.name, icon: component.icon },
  ];
}

export function chipsFor(kind: Kind): readonly Placeable[] {
  return LIBRARY[kind];
}

export function chipCount(kind: Kind): number {
  return LIBRARY[kind].length;
}

export const KIND_ORDER: readonly Kind[] = KINDS;

/** Top-left of a chip centred on a drop, snapped to the 8px grid. */
export function placeOrigin(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.round((x - NODE_W / 2) / GRID) * GRID,
    y: Math.round((y - NODE_H / 2) / GRID) * GRID,
  };
}
