export type Point = {
  x: number;
  y: number;
  /** Pressure in 0..1. */
  p: number;
  /** event.timeStamp (ms). */
  t?: number;
  /** Pencil altitude, radians (π/2 = upright). */
  alt?: number;
  /** Pencil azimuth, radians. */
  az?: number;
};

export type InkLineStyle = "solid" | "dotted" | "dashed" | "zigzag" | "wavy";

export type Stroke = {
  id: string;
  color: string;
  /** Base nib width in world units. */
  size: number;
  /** World coordinates, never screen. */
  points: Point[];
  /** Cached [minX, minY, maxX, maxY], recomputed on commit. */
  bbox: [number, number, number, number];
  /** Radians. Geometry is stored unrotated; this is applied around the item center. */
  rotation?: number;
  /** Parent frame, if any. */
  frameId?: string;
  /** Pencil line style. Missing reads as solid so v1 files stay valid. */
  lineStyle?: InkLineStyle;
  /** Innermost group first, outermost last. Missing or empty means ungrouped. */
  groupIds?: string[];
  locked?: boolean;
  /** 0..1. Missing reads as 1. */
  opacity?: number;
  /** Soft highlighter ink — multiply blend. */
  highlighter?: boolean;
  /** Reveal order for step playback. Missing or 0 = always visible. */
  step?: number;
};

export type Vec2 = { x: number; y: number };

export type FillMode = "none" | "tint" | "solid";
export type FlowMotion = { speed?: number; density?: number; reverse?: boolean };
export type PulseMotion = { hz?: number; enabled?: boolean };
export type ConnectorRoute = "straight" | "curve" | "z";
/** Edge of a component. `null` on a connector end means the side is chosen automatically. */
export type PortSide = "n" | "e" | "s" | "w";
export type ArrowEnd = "none" | "arrow";
export type TextAlign = "left" | "center" | "right";
export type TextList = "none" | "bullet" | "number";
export type TextStyle = {
  /** World px. Missing keeps the auto size from the box / stroke. */
  fontSize?: number;
  /** Glyph color only — not the card, stamp, or stroke. */
  color?: string;
  align?: TextAlign;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  list?: TextList;
};
export type StampStyle = "arch";
export type StampKind =
  | "db"
  | "queue"
  | "person"
  | "cloud"
  | "hex"
  | "client"
  | "laptop"
  | "phone"
  | "cdn"
  | "gateway"
  | "loadBalancer"
  | "server"
  | "workers"
  | "function"
  | "cache"
  | "storage"
  | "eventBus"
  | "users"
  | "cart"
  | "payment"
  | "inventory"
  | "auth"
  | "monitor"
  | "kafka"
  | "s3"
  | "fcm"
  | "aws"
  | "azure"
  | "gcp"
  | "cloudflare"
  | "oracleCloud"
  | "digitalOcean"
  | "alibaba"
  | "redis"
  | "memcached"
  | "elasticache"
  | "hazelcast"
  | "keydb"
  | "postgres"
  | "mysql"
  | "mongodb"
  | "dynamodb"
  | "cassandra"
  | "sqlite"
  | "sqlserver"
  | "oracleDb"
  | "snowflake"
  | "bigquery"
  | "cosmosdb"
  | "elasticsearch"
  | "neo4j"
  | "stripe"
  | "paypal"
  | "razorpay"
  | "square"
  | "applePay"
  | "googlePay"
  | "adyen"
  | "visa"
  | "mastercard"
  | "amazonPay"
  | "upi";

type ShapeCommon = {
  id: string;
  color: string;
  size: number;
  bbox: [number, number, number, number];
  rotation?: number;
  /** Centered label, or body text for text/note/frame. */
  text?: string;
  /** Whole-box type style. Missing fields keep the current look. */
  textStyle?: TextStyle;
  fill?: FillMode;
  fillColor?: string;
  /** Runtime fact only — a pod count or instance type, never a description. */
  meta?: string;
  frameId?: string;
  /** Innermost group first, outermost last. Missing or empty means ungrouped. */
  groupIds?: string[];
  locked?: boolean;
  /** 0..1. Missing reads as 1. */
  opacity?: number;
  step?: number;
  pulse?: PulseMotion;
};

export type CircleShape = ShapeCommon & {
  kind: "circle";
  cx: number;
  cy: number;
  rx: number;
  ry: number;
};

export type ArrowShape = ShapeCommon & {
  kind: "arrow";
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  route?: ConnectorRoute;
  bend?: Vec2;
};

export type RectShape = ShapeCommon & {
  kind: "rect";
  x: number;
  y: number;
  w: number;
  h: number;
};

export type PolygonShape = ShapeCommon & {
  kind: "polygon";
  vertices: Vec2[];
};

export type CylinderShape = ShapeCommon & {
  kind: "cylinder";
  x: number;
  y: number;
  w: number;
  h: number;
};

export type BoxShape = ShapeCommon & {
  kind: "text" | "note" | "frame" | "stamp" | "image";
  x: number;
  y: number;
  w: number;
  h: number;
  stamp?: StampKind;
  /** Clean architecture card. Missing means the original sketch stamp. */
  stampStyle?: StampStyle;
  /** Data URL for imported images. */
  src?: string;
  naturalW?: number;
  naturalH?: number;
};

export type Shape =
  | CircleShape
  | RectShape
  | PolygonShape
  | CylinderShape
  | ArrowShape
  | BoxShape;

export type Connector = {
  id: string;
  fromId?: string;
  toId?: string;
  /** Free start when `fromId` is missing. */
  start?: Vec2;
  /** Free end when `toId` is missing. */
  end?: Vec2;
  /** Local angle on the from-shape so the landing stays on the aimed side. */
  fromFocus?: number;
  /** Local angle on the to-shape so the landing stays on the aimed side. */
  toFocus?: number;
  /** Pinned edge. `null` re-picks the edge that faces the other shape. Missing means a legacy connector. */
  fromSide?: PortSide | null;
  /** Pinned edge. `null` re-picks the edge that faces the other shape. Missing means a legacy connector. */
  toSide?: PortSide | null;
  color: string;
  size: number;
  /** Midpoint label sitting in a gap on the arrow. */
  text?: string;
  textStyle?: TextStyle;
  dashed?: boolean;
  route?: ConnectorRoute;
  /** Curve control point, or Z spine (x) in world space. */
  bend?: Vec2;
  startArrow?: ArrowEnd;
  endArrow?: ArrowEnd;
  locked?: boolean;
  opacity?: number;
  step?: number;
  flow?: FlowMotion;
};

export type DraftBindEnd = { id: string; point: Vec2 };
export type DraftBind = {
  from?: DraftBindEnd;
  to?: DraftBindEnd;
  rawEnd?: Vec2;
  toEnteredAt?: number;
};

export type SceneItem =
  | { bucket: "strokes"; value: Stroke }
  | { bucket: "shapes"; value: Shape }
  | { bucket: "connectors"; value: Connector };

/** World → screen: `screen = world * scale + offset`. */
export type Camera = {
  x: number;
  y: number;
  scale: number;
};

export type ShapeKind =
  | "circle"
  | "rect"
  | "triangle"
  | "diamond"
  | "cylinder"
  | "arrow"
  | "note"
  | "text"
  | "frame"
  | "stamp"
  | "image";

export type Tool = "pen" | "eraser" | "hand" | "select" | "laser" | ShapeKind;

export const ZOOM_MIN = 0.05;
export const ZOOM_MAX = 24;
export const GRID_HIDE_ZOOM = 0.4;
export const DPR_MAX = 3;
export const GRID_SPACING = 48;

/** Static world-space fixture used to verify the camera in milestone 1. */
export const TEST_RECT = {
  x: -140,
  y: -90,
  w: 280,
  h: 180,
} as const;
