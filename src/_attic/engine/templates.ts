import { toWorld } from "./camera";
import { makeLink } from "./connect";
import { pushOp } from "./history";
import { markPaperDirty, markSelectionChanged, scene } from "./scene";
import { createShapeFromBox } from "./shapes";
import { NODE_H, NODE_W } from "./theme";
import { useUI } from "../ui/store";
import type { SceneItem, Shape, StampKind } from "./types";

type NodeSpec = {
  key: string;
  stamp: StampKind;
  label: string;
  meta?: string;
  col: number;
  row: number;
};

type TemplateSpec = {
  id: string;
  name: string;
  nodes: NodeSpec[];
  links: { from: string; to: string }[];
};

const GAP_X = 48;
const GAP_Y = 36;

export const TEMPLATES: readonly TemplateSpec[] = [
  {
    id: "three-tier",
    name: "Three-tier web",
    nodes: [
      { key: "client", stamp: "client", label: "Client", col: 0, row: 0 },
      { key: "lb", stamp: "loadBalancer", label: "Load balancer", col: 1, row: 0 },
      { key: "api", stamp: "server", label: "API", meta: "3 pods", col: 2, row: 0 },
      { key: "db", stamp: "postgres", label: "Postgres", col: 3, row: 0 },
      { key: "cache", stamp: "redis", label: "Redis", col: 2, row: 1 },
    ],
    links: [
      { from: "client", to: "lb" },
      { from: "lb", to: "api" },
      { from: "api", to: "db" },
      { from: "api", to: "cache" },
    ],
  },
  {
    id: "events",
    name: "Event-driven",
    nodes: [
      { key: "api", stamp: "server", label: "API", col: 0, row: 0 },
      { key: "bus", stamp: "kafka", label: "Kafka", col: 1, row: 0 },
      { key: "worker", stamp: "workers", label: "Workers", col: 2, row: 0 },
      { key: "db", stamp: "postgres", label: "Postgres", col: 3, row: 0 },
    ],
    links: [
      { from: "api", to: "bus" },
      { from: "bus", to: "worker" },
      { from: "worker", to: "db" },
    ],
  },
  {
    id: "k8s",
    name: "Services on Kubernetes",
    nodes: [
      { key: "gw", stamp: "gateway", label: "Gateway", col: 0, row: 0 },
      { key: "orders", stamp: "server", label: "Orders", meta: "2 pods", col: 1, row: 0 },
      { key: "inv", stamp: "server", label: "Inventory", meta: "2 pods", col: 1, row: 1 },
      { key: "db", stamp: "postgres", label: "Postgres", col: 2, row: 0 },
    ],
    links: [
      { from: "gw", to: "orders" },
      { from: "gw", to: "inv" },
      { from: "orders", to: "db" },
    ],
  },
  {
    id: "pipeline",
    name: "Data pipeline",
    nodes: [
      { key: "src", stamp: "storage", label: "Source", col: 0, row: 0 },
      { key: "q", stamp: "queue", label: "Queue", col: 1, row: 0 },
      { key: "job", stamp: "workers", label: "Job", col: 2, row: 0 },
      { key: "wh", stamp: "snowflake", label: "Warehouse", col: 3, row: 0 },
    ],
    links: [
      { from: "src", to: "q" },
      { from: "q", to: "job" },
      { from: "job", to: "wh" },
    ],
  },
  {
    id: "mobile",
    name: "Mobile backend",
    nodes: [
      { key: "phone", stamp: "phone", label: "App", col: 0, row: 0 },
      { key: "api", stamp: "gateway", label: "API", col: 1, row: 0 },
      { key: "db", stamp: "postgres", label: "Postgres", col: 2, row: 0 },
      { key: "push", stamp: "fcm", label: "Push", col: 2, row: 1 },
    ],
    links: [
      { from: "phone", to: "api" },
      { from: "api", to: "db" },
      { from: "api", to: "push" },
    ],
  },
  {
    id: "regions",
    name: "Multi-region",
    nodes: [
      { key: "client", stamp: "client", label: "Client", col: 0, row: 0 },
      { key: "east", stamp: "loadBalancer", label: "East", col: 1, row: 0 },
      { key: "west", stamp: "loadBalancer", label: "West", col: 1, row: 1 },
      { key: "eastApi", stamp: "server", label: "API east", col: 2, row: 0 },
      { key: "westApi", stamp: "server", label: "API west", col: 2, row: 1 },
    ],
    links: [
      { from: "client", to: "east" },
      { from: "client", to: "west" },
      { from: "east", to: "eastApi" },
      { from: "west", to: "westApi" },
    ],
  },
];

export const ZONES = ["VPC", "Region", "Availability zone", "Trust boundary"] as const;

function viewCenter(): { x: number; y: number } {
  const el = document.querySelector<HTMLElement>("[data-ic-viewport]");
  return toWorld(el ? el.clientWidth / 2 : 480, el ? el.clientHeight / 2 : 320);
}

function placeStamp(spec: NodeSpec, originX: number, originY: number, color: string): Shape | null {
  const x = originX + spec.col * (NODE_W + GAP_X);
  const y = originY + spec.row * (NODE_H + GAP_Y);
  const shape = createShapeFromBox("stamp", x, y, x + NODE_W, y + NODE_H, color, 2, false, {
    stamp: spec.stamp,
    stampStyle: "arch",
  });
  if (!shape || shape.kind !== "stamp") return null;
  shape.text = spec.label;
  if (spec.meta) shape.meta = spec.meta;
  return shape;
}

export function placeTemplate(id: string): void {
  const spec = TEMPLATES.find((item) => item.id === id);
  if (!spec) return;
  const center = viewCenter();
  const cols = Math.max(...spec.nodes.map((node) => node.col)) + 1;
  const rows = Math.max(...spec.nodes.map((node) => node.row)) + 1;
  const width = cols * NODE_W + (cols - 1) * GAP_X;
  const height = rows * NODE_H + (rows - 1) * GAP_Y;
  const originX = center.x - width / 2;
  const originY = center.y - height / 2;
  const color = useUI.getState().color;
  const shapes: Shape[] = [];
  const keys = new Map<string, string>();
  for (const node of spec.nodes) {
    const shape = placeStamp(node, originX, originY, color);
    if (!shape) continue;
    scene.shapes.push(shape);
    shapes.push(shape);
    keys.set(node.key, shape.id);
  }
  const items: SceneItem[] = shapes.map((shape) => ({ bucket: "shapes", value: shape }));
  for (const link of spec.links) {
    const fromId = keys.get(link.from);
    const toId = keys.get(link.to);
    if (!fromId || !toId) continue;
    const connector = makeLink(fromId, toId, null, null);
    if (!connector) continue;
    scene.connectors.push(connector);
    items.push({ bucket: "connectors", value: connector });
  }
  if (items.length === 0) return;
  pushOp({ type: "addMany", items });
  scene.selectedIds = shapes.map((shape) => shape.id);
  markSelectionChanged();
  markPaperDirty();
}

export function placeZone(title: string): void {
  const center = viewCenter();
  const w = 480;
  const h = 280;
  const shape = createShapeFromBox(
    "frame",
    center.x - w / 2,
    center.y - h / 2,
    center.x + w / 2,
    center.y + h / 2,
    useUI.getState().color,
    2,
    false,
  );
  if (!shape || shape.kind !== "frame") return;
  shape.text = title;
  scene.shapes.push(shape);
  pushOp({ type: "add", item: { bucket: "shapes", value: shape } });
  scene.selectedIds = [shape.id];
  markSelectionChanged();
  markPaperDirty();
}
