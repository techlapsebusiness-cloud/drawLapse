import type { StampKind } from "./types";

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const PROVIDERS = new Set<StampKind>([
  "aws",
  "azure",
  "gcp",
  "cloudflare",
  "oracleCloud",
  "digitalOcean",
  "alibaba",
  "s3",
  "kafka",
  "fcm",
  "redis",
  "memcached",
  "elasticache",
  "hazelcast",
  "keydb",
  "postgres",
  "mysql",
  "mongodb",
  "dynamodb",
  "cassandra",
  "sqlite",
  "sqlserver",
  "oracleDb",
  "snowflake",
  "bigquery",
  "cosmosdb",
  "elasticsearch",
  "neo4j",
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

export function isProviderLogo(kind: StampKind): boolean {
  return PROVIDERS.has(kind);
}

function fillStroke(ctx: CanvasRenderingContext2D, fill: string, stroke?: string): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke ?? fill;
  ctx.stroke();
}

export function drawProviderLogo(
  ctx: CanvasRenderingContext2D,
  kind: StampKind,
  cx: number,
  cy: number,
  s: number,
): boolean {
  if (!PROVIDERS.has(kind)) return false;
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(1.4, s * 0.1);
  switch (kind) {
    case "aws":
      drawAws(ctx, cx, cy, s);
      break;
    case "azure":
      drawAzure(ctx, cx, cy, s);
      break;
    case "gcp":
      drawGcp(ctx, cx, cy, s);
      break;
    case "cloudflare":
      drawCloudflare(ctx, cx, cy, s);
      break;
    case "oracleCloud":
      drawOracle(ctx, cx, cy, s);
      break;
    case "digitalOcean":
      drawDroplet(ctx, cx, cy, s, "#0080FF");
      break;
    case "alibaba":
      drawAlibaba(ctx, cx, cy, s);
      break;
    case "s3":
      drawS3(ctx, cx, cy, s);
      break;
    case "kafka":
      drawKafka(ctx, cx, cy, s);
      break;
    case "fcm":
      drawFcm(ctx, cx, cy, s);
      break;
    case "redis":
      drawRedis(ctx, cx, cy, s);
      break;
    case "memcached":
      drawMemcached(ctx, cx, cy, s);
      break;
    case "elasticache":
      drawElasticache(ctx, cx, cy, s);
      break;
    case "hazelcast":
      drawHazelcast(ctx, cx, cy, s);
      break;
    case "keydb":
      drawKeyDb(ctx, cx, cy, s);
      break;
    case "postgres":
      drawPostgres(ctx, cx, cy, s);
      break;
    case "mysql":
      drawMysql(ctx, cx, cy, s);
      break;
    case "mongodb":
      drawMongodb(ctx, cx, cy, s);
      break;
    case "dynamodb":
      drawDynamodb(ctx, cx, cy, s);
      break;
    case "cassandra":
      drawCassandra(ctx, cx, cy, s);
      break;
    case "sqlite":
      drawSqlite(ctx, cx, cy, s);
      break;
    case "sqlserver":
      drawSqlServer(ctx, cx, cy, s);
      break;
    case "oracleDb":
      drawOracle(ctx, cx, cy, s);
      break;
    case "snowflake":
      drawSnowflake(ctx, cx, cy, s);
      break;
    case "bigquery":
      drawBigquery(ctx, cx, cy, s);
      break;
    case "cosmosdb":
      drawCosmos(ctx, cx, cy, s);
      break;
    case "elasticsearch":
      drawElastic(ctx, cx, cy, s);
      break;
    case "neo4j":
      drawNeo4j(ctx, cx, cy, s);
      break;
    case "stripe":
      drawStripe(ctx, cx, cy, s);
      break;
    case "paypal":
      drawPaypal(ctx, cx, cy, s);
      break;
    case "razorpay":
      drawRazorpay(ctx, cx, cy, s);
      break;
    case "square":
      drawSquarePay(ctx, cx, cy, s);
      break;
    case "applePay":
      drawApplePay(ctx, cx, cy, s);
      break;
    case "googlePay":
      drawGooglePay(ctx, cx, cy, s);
      break;
    case "adyen":
      drawAdyen(ctx, cx, cy, s);
      break;
    case "visa":
      drawVisa(ctx, cx, cy, s);
      break;
    case "mastercard":
      drawMastercard(ctx, cx, cy, s);
      break;
    case "amazonPay":
      drawAmazonPay(ctx, cx, cy, s);
      break;
    case "upi":
      drawUpi(ctx, cx, cy, s);
      break;
    default:
      ctx.restore();
      return false;
  }
  ctx.restore();
  return true;
}

function drawAws(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  const cube = (ox: number, oy: number, sc: number, top: string, left: string, right: string) => {
    ctx.beginPath();
    ctx.moveTo(cx + ox, cy + oy - sc);
    ctx.lineTo(cx + ox + sc * 0.86, cy + oy - sc * 0.5);
    ctx.lineTo(cx + ox, cy + oy);
    ctx.lineTo(cx + ox - sc * 0.86, cy + oy - sc * 0.5);
    ctx.closePath();
    ctx.fillStyle = top;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + ox - sc * 0.86, cy + oy - sc * 0.5);
    ctx.lineTo(cx + ox, cy + oy);
    ctx.lineTo(cx + ox, cy + oy + sc);
    ctx.lineTo(cx + ox - sc * 0.86, cy + oy + sc * 0.5);
    ctx.closePath();
    ctx.fillStyle = left;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + ox + sc * 0.86, cy + oy - sc * 0.5);
    ctx.lineTo(cx + ox, cy + oy);
    ctx.lineTo(cx + ox, cy + oy + sc);
    ctx.lineTo(cx + ox + sc * 0.86, cy + oy + sc * 0.5);
    ctx.closePath();
    ctx.fillStyle = right;
    ctx.fill();
  };
  cube(0, -s * 0.22, s * 0.48, "#FFB84D", "#E38B00", "#C97300");
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.95, cy + s * 0.42);
  ctx.quadraticCurveTo(cx, cy + s * 1.05, cx + s * 0.95, cy + s * 0.42);
  ctx.strokeStyle = "#FF9900";
  ctx.lineWidth = Math.max(2.4, s * 0.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.58, cy + s * 0.68);
  ctx.lineTo(cx + s * 0.95, cy + s * 0.42);
  ctx.lineTo(cx + s * 0.78, cy + s * 0.88);
  ctx.stroke();
}

function drawAzure(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  const panes: [number, number, string][] = [
    [-0.42, -0.42, "#50E6FF"],
    [0.42, -0.42, "#3CCBF4"],
    [-0.42, 0.42, "#0078D4"],
    [0.42, 0.42, "#005A9E"],
  ];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.22);
  for (const [dx, dy, color] of panes) {
    roundedRectPath(ctx, s * dx - s * 0.34, s * dy - s * 0.34, s * 0.68, s * 0.68, s * 0.06);
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.restore();
}

function drawGcp(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  const parts: [number, string][] = [
    [-Math.PI / 2, "#EA4335"],
    [Math.PI * 0.15, "#FBBC05"],
    [Math.PI * 0.85, "#34A853"],
  ];
  for (const [a, color] of parts) {
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * s * 0.32, cy + Math.sin(a) * s * 0.32, s * 0.48, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.28, 0, Math.PI * 2);
  fillStroke(ctx, "#4285F4", "#1A73E8");
}

function drawCloudflare(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.arc(cx - s * 0.38, cy + s * 0.22, s * 0.42, 0, Math.PI * 2);
  ctx.arc(cx + s * 0.12, cy + s * 0.08, s * 0.55, 0, Math.PI * 2);
  ctx.arc(cx + s * 0.48, cy + s * 0.28, s * 0.32, 0, Math.PI * 2);
  fillStroke(ctx, "#F6821F", "#C45D0F");
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.72, cy + s * 0.38);
  ctx.quadraticCurveTo(cx - s * 0.1, cy + s * 0.08, cx + s * 0.55, cy + s * 0.32);
  ctx.strokeStyle = "#FAAD3F";
  ctx.lineWidth = Math.max(2.2, s * 0.14);
  ctx.stroke();
}

function drawOracle(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  roundedRectPath(ctx, cx - s, cy - s * 0.42, s * 2, s * 0.84, s * 0.42);
  ctx.lineWidth = Math.max(2.6, s * 0.2);
  ctx.strokeStyle = "#C74634";
  ctx.stroke();
  roundedRectPath(ctx, cx - s * 0.72, cy - s * 0.18, s * 1.44, s * 0.36, s * 0.08);
  ctx.fillStyle = "#C74634";
  ctx.fill();
}

function drawDroplet(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, color: string): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - s);
  ctx.bezierCurveTo(cx + s * 0.85, cy - s * 0.15, cx + s * 0.7, cy + s * 0.85, cx, cy + s);
  ctx.bezierCurveTo(cx - s * 0.7, cy + s * 0.85, cx - s * 0.85, cy - s * 0.15, cx, cy - s);
  fillStroke(ctx, color, "#005BBB");
}

function drawS3(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.ellipse(cx, cy + s * 0.55, s * 0.72, s * 0.22, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#C45A12";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.72, cy - s * 0.05);
  ctx.lineTo(cx - s * 0.72, cy + s * 0.55);
  ctx.ellipse(cx, cy + s * 0.55, s * 0.72, s * 0.22, 0, Math.PI, 0, true);
  ctx.lineTo(cx + s * 0.72, cy - s * 0.05);
  ctx.closePath();
  ctx.fillStyle = "#E36F26";
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx, cy - s * 0.08, s * 0.72, s * 0.28, 0, 0, Math.PI * 2);
  fillStroke(ctx, "#F4A15A", "#C45A12");
}

function drawKafka(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  const bar = (oy: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.85, cy + oy);
    ctx.lineTo(cx + s * 0.55, cy + oy - s * 0.22);
    ctx.lineTo(cx + s * 0.85, cy + oy);
    ctx.lineTo(cx - s * 0.55, cy + oy + s * 0.22);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  bar(s * 0.42, "#5C5856");
  bar(0, "#8A8580");
  bar(-s * 0.42, "#5C5856");
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.05, cy - s * 0.72);
  ctx.lineTo(cx + s * 0.55, cy - s * 0.28);
  ctx.lineTo(cx + s * 0.18, cy - s * 0.18);
  ctx.closePath();
  ctx.fillStyle = "#E44D26";
  ctx.fill();
}

function drawFcm(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  const tri = (sc: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * sc);
    ctx.lineTo(cx + s * sc * 0.92, cy + s * sc * 0.78);
    ctx.lineTo(cx - s * sc * 0.92, cy + s * sc * 0.78);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  tri(1, "#FFCA28");
  tri(0.62, "#FFA000");
  tri(0.32, "#FF6F00");
}

function drawAlibaba(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.arc(cx, cy, s, Math.PI * 0.15, Math.PI - Math.PI * 0.15);
  ctx.strokeStyle = "#FF6A00";
  ctx.lineWidth = Math.max(3.2, s * 0.28);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.55, cy + s * 0.42);
  ctx.lineTo(cx + s * 0.88, cy + s * 0.08);
  ctx.lineTo(cx + s * 0.62, cy + s * 0.72);
  ctx.fillStyle = "#FF6A00";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.22, cy - s * 0.55);
  ctx.lineTo(cx, cy - s * 0.12);
  ctx.lineTo(cx + s * 0.22, cy - s * 0.55);
  ctx.strokeStyle = "#FF6A00";
  ctx.lineWidth = Math.max(2.6, s * 0.18);
  ctx.stroke();
}

function drawRedis(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  const cube = (ox: number, oy: number, sc: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(cx + ox, cy + oy - sc);
    ctx.lineTo(cx + ox + sc * 0.86, cy + oy - sc * 0.5);
    ctx.lineTo(cx + ox, cy + oy);
    ctx.lineTo(cx + ox - sc * 0.86, cy + oy - sc * 0.5);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + ox - sc * 0.86, cy + oy - sc * 0.5);
    ctx.lineTo(cx + ox, cy + oy);
    ctx.lineTo(cx + ox, cy + oy + sc);
    ctx.lineTo(cx + ox - sc * 0.86, cy + oy + sc * 0.5);
    ctx.closePath();
    ctx.fillStyle = "#A41E11";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + ox + sc * 0.86, cy + oy - sc * 0.5);
    ctx.lineTo(cx + ox, cy + oy);
    ctx.lineTo(cx + ox, cy + oy + sc);
    ctx.lineTo(cx + ox + sc * 0.86, cy + oy + sc * 0.5);
    ctx.closePath();
    ctx.fillStyle = "#8B1A10";
    ctx.fill();
  };
  cube(0, s * 0.28, s * 0.55, "#DC382D");
  cube(0, -s * 0.22, s * 0.42, "#FF4436");
}

function drawMemcached(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.95, 0, Math.PI * 2);
  fillStroke(ctx, "#21A366", "#167348");
  ctx.font = `700 ${Math.max(10, s * 0.95)}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  ctx.fillText("M", cx, cy + s * 0.06);
}

function drawElasticache(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - s);
  ctx.lineTo(cx + s * 0.86, cy - s * 0.5);
  ctx.lineTo(cx + s * 0.86, cy + s * 0.5);
  ctx.lineTo(cx, cy + s);
  ctx.lineTo(cx - s * 0.86, cy + s * 0.5);
  ctx.lineTo(cx - s * 0.86, cy - s * 0.5);
  ctx.closePath();
  fillStroke(ctx, "#C925D1", "#8E1A96");
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.35, cy);
  ctx.lineTo(cx + s * 0.1, cy);
  ctx.arc(cx + s * 0.28, cy, s * 0.18, Math.PI, Math.PI * 2);
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = Math.max(2, s * 0.12);
  ctx.stroke();
}

function drawHazelcast(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
    const x = cx + Math.cos(a) * s;
    const y = cy + Math.sin(a) * s;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  fillStroke(ctx, "#FF5F00", "#C24700");
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.32, 0, Math.PI * 2);
  ctx.fillStyle = "#002A36";
  ctx.fill();
}

function drawKeyDb(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.arc(cx - s * 0.35, cy, s * 0.48, 0, Math.PI * 2);
  fillStroke(ctx, "#E31C25", "#A3141A");
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.05, cy);
  ctx.lineTo(cx + s * 0.95, cy);
  ctx.moveTo(cx + s * 0.55, cy);
  ctx.lineTo(cx + s * 0.55, cy + s * 0.35);
  ctx.moveTo(cx + s * 0.78, cy);
  ctx.lineTo(cx + s * 0.78, cy + s * 0.22);
  ctx.strokeStyle = "#E31C25";
  ctx.lineWidth = Math.max(2.4, s * 0.16);
  ctx.stroke();
}

function drawPostgres(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.ellipse(cx, cy + s * 0.08, s * 0.72, s * 0.78, 0, 0, Math.PI * 2);
  fillStroke(ctx, "#336791", "#1F415C");
  ctx.beginPath();
  ctx.ellipse(cx - s * 0.72, cy - s * 0.15, s * 0.32, s * 0.42, -0.4, 0, Math.PI * 2);
  ctx.ellipse(cx + s * 0.72, cy - s * 0.15, s * 0.32, s * 0.42, 0.4, 0, Math.PI * 2);
  ctx.fillStyle = "#336791";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx - s * 0.22, cy - s * 0.08, s * 0.1, 0, Math.PI * 2);
  ctx.arc(cx + s * 0.22, cy - s * 0.08, s * 0.1, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.15);
  ctx.quadraticCurveTo(cx + s * 0.12, cy + s * 0.55, cx, cy + s * 0.72);
  ctx.strokeStyle = "#1F415C";
  ctx.stroke();
}

function drawMysql(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.85, cy + s * 0.15);
  ctx.quadraticCurveTo(cx - s * 0.2, cy - s * 1.15, cx + s * 0.75, cy - s * 0.05);
  ctx.quadraticCurveTo(cx + s * 1.05, cy + s * 0.45, cx + s * 0.35, cy + s * 0.55);
  ctx.quadraticCurveTo(cx - s * 0.15, cy + s * 0.95, cx - s * 0.85, cy + s * 0.15);
  fillStroke(ctx, "#00758F", "#005466");
  ctx.beginPath();
  ctx.arc(cx + s * 0.42, cy - s * 0.08, s * 0.12, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
}

function drawMongodb(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - s);
  ctx.bezierCurveTo(cx + s * 0.72, cy - s * 0.15, cx + s * 0.55, cy + s * 0.55, cx, cy + s);
  ctx.bezierCurveTo(cx - s * 0.55, cy + s * 0.55, cx - s * 0.72, cy - s * 0.15, cx, cy - s);
  fillStroke(ctx, "#47A248", "#2E7D32");
  ctx.beginPath();
  ctx.moveTo(cx, cy - s * 0.55);
  ctx.lineTo(cx, cy + s * 0.75);
  ctx.strokeStyle = "#1B5E20";
  ctx.lineWidth = Math.max(1.8, s * 0.1);
  ctx.stroke();
}

function drawDynamodb(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - s);
  ctx.lineTo(cx + s * 0.9, cy - s * 0.35);
  ctx.lineTo(cx + s * 0.9, cy + s * 0.45);
  ctx.lineTo(cx, cy + s);
  ctx.lineTo(cx - s * 0.9, cy + s * 0.45);
  ctx.lineTo(cx - s * 0.9, cy - s * 0.35);
  ctx.closePath();
  fillStroke(ctx, "#4053D6", "#2A38A0");
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.9, cy - s * 0.35);
  ctx.lineTo(cx, cy + s * 0.15);
  ctx.lineTo(cx + s * 0.9, cy - s * 0.35);
  ctx.moveTo(cx, cy + s * 0.15);
  ctx.lineTo(cx, cy + s);
  ctx.strokeStyle = "#9FA8FF";
  ctx.stroke();
}

function drawCassandra(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.ellipse(cx, cy, s * 0.55, s * 0.95, 0, 0, Math.PI * 2);
  fillStroke(ctx, "#1287B1", "#0B5E7A");
  ctx.beginPath();
  ctx.ellipse(cx, cy, s * 0.28, s * 0.48, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#0B3A4A";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.16, 0, Math.PI * 2);
  ctx.fillStyle = "#7FDBFF";
  ctx.fill();
}

function drawSqlite(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  roundedRectPath(ctx, cx - s * 0.7, cy - s, s * 1.4, s * 2, s * 0.12);
  fillStroke(ctx, "#003B57", "#00263A");
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.42, cy - s * 0.45);
  ctx.lineTo(cx + s * 0.42, cy - s * 0.45);
  ctx.moveTo(cx - s * 0.42, cy - s * 0.1);
  ctx.lineTo(cx + s * 0.22, cy - s * 0.1);
  ctx.moveTo(cx - s * 0.42, cy + s * 0.25);
  ctx.lineTo(cx + s * 0.35, cy + s * 0.25);
  ctx.strokeStyle = "#7FB3C8";
  ctx.stroke();
}

function drawSqlServer(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  const colors = ["#F25022", "#7FBA00", "#00A4EF", "#FFB900"];
  const cells = [
    [-0.42, -0.42],
    [0.42, -0.42],
    [-0.42, 0.42],
    [0.42, 0.42],
  ] as const;
  cells.forEach(([dx, dy], i) => {
    roundedRectPath(ctx, cx + s * dx - s * 0.36, cy + s * dy - s * 0.36, s * 0.72, s * 0.72, s * 0.06);
    ctx.fillStyle = colors[i] ?? "#333";
    ctx.fill();
  });
}

function drawSnowflake(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.22, 0, Math.PI * 2);
  fillStroke(ctx, "#29B5E8", "#1488B3");
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * s * 0.28, cy + Math.sin(a) * s * 0.28);
    ctx.lineTo(cx + Math.cos(a) * s, cy + Math.sin(a) * s);
    ctx.moveTo(cx + Math.cos(a) * s * 0.65, cy + Math.sin(a) * s * 0.65);
    ctx.lineTo(cx + Math.cos(a + 0.4) * s * 0.82, cy + Math.sin(a + 0.4) * s * 0.82);
    ctx.moveTo(cx + Math.cos(a) * s * 0.65, cy + Math.sin(a) * s * 0.65);
    ctx.lineTo(cx + Math.cos(a - 0.4) * s * 0.82, cy + Math.sin(a - 0.4) * s * 0.82);
    ctx.strokeStyle = "#29B5E8";
    ctx.lineWidth = Math.max(2, s * 0.12);
    ctx.stroke();
  }
}

function drawBigquery(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.arc(cx - s * 0.15, cy - s * 0.15, s * 0.62, 0, Math.PI * 2);
  fillStroke(ctx, "#669DF6", "#1A73E8");
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.28, cy + s * 0.28);
  ctx.lineTo(cx + s * 0.85, cy + s * 0.85);
  ctx.strokeStyle = "#1A73E8";
  ctx.lineWidth = Math.max(2.6, s * 0.18);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx - s * 0.15, cy - s * 0.15, s * 0.28, 0, Math.PI * 2);
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = Math.max(1.8, s * 0.1);
  ctx.stroke();
}

function drawCosmos(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.32, 0, Math.PI * 2);
  fillStroke(ctx, "#0078D4", "#005A9E");
  ctx.beginPath();
  ctx.ellipse(cx, cy, s, s * 0.38, 0.45, 0, Math.PI * 2);
  ctx.strokeStyle = "#50E6FF";
  ctx.lineWidth = Math.max(2, s * 0.12);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx, cy, s * 0.72, s * 0.28, -0.5, 0, Math.PI * 2);
  ctx.stroke();
}

function drawElastic(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.arc(cx, cy, s, 0, Math.PI * 2);
  fillStroke(ctx, "#FEC514", "#C9A000");
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.45, cy - s * 0.15);
  ctx.quadraticCurveTo(cx, cy - s * 0.55, cx + s * 0.45, cy - s * 0.15);
  ctx.moveTo(cx - s * 0.45, cy + s * 0.2);
  ctx.quadraticCurveTo(cx, cy + s * 0.55, cx + s * 0.45, cy + s * 0.2);
  ctx.strokeStyle = "#1D1D1D";
  ctx.lineWidth = Math.max(2.2, s * 0.14);
  ctx.stroke();
}

function drawNeo4j(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  const nodes = [
    [cx, cy - s * 0.55],
    [cx - s * 0.7, cy + s * 0.45],
    [cx + s * 0.7, cy + s * 0.45],
    [cx, cy + s * 0.05],
  ] as const;
  ctx.beginPath();
  ctx.moveTo(nodes[0][0], nodes[0][1]);
  ctx.lineTo(nodes[3][0], nodes[3][1]);
  ctx.lineTo(nodes[1][0], nodes[1][1]);
  ctx.moveTo(nodes[3][0], nodes[3][1]);
  ctx.lineTo(nodes[2][0], nodes[2][1]);
  ctx.strokeStyle = "#018BFF";
  ctx.lineWidth = Math.max(2.2, s * 0.14);
  ctx.stroke();
  for (const [x, y] of nodes) {
    ctx.beginPath();
    ctx.arc(x, y, s * 0.22, 0, Math.PI * 2);
    fillStroke(ctx, "#018BFF", "#015C99");
  }
}

function drawStripe(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  roundedRectPath(ctx, cx - s * 0.85, cy - s * 0.85, s * 1.7, s * 1.7, s * 0.28);
  fillStroke(ctx, "#635BFF", "#4B44C9");
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.35, cy - s * 0.28);
  ctx.bezierCurveTo(cx - s * 0.05, cy - s * 0.55, cx + s * 0.45, cy - s * 0.05, cx + s * 0.2, cy + s * 0.22);
  ctx.bezierCurveTo(cx, cy + s * 0.45, cx - s * 0.4, cy + s * 0.12, cx - s * 0.18, cy - s * 0.05);
  ctx.fillStyle = "#fff";
  ctx.fill();
}

function drawPaypal(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  const loop = (ox: number, oy: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(cx + ox - s * 0.22, cy + oy + s * 0.75);
    ctx.lineTo(cx + ox - s * 0.35, cy + oy - s * 0.55);
    ctx.quadraticCurveTo(cx + ox + s * 0.55, cy + oy - s * 0.75, cx + ox + s * 0.35, cy + oy + s * 0.05);
    ctx.quadraticCurveTo(cx + ox + s * 0.15, cy + oy + s * 0.45, cx + ox - s * 0.22, cy + oy + s * 0.75);
    ctx.fillStyle = color;
    ctx.fill();
  };
  loop(-s * 0.12, 0, "#003087");
  loop(s * 0.18, s * 0.08, "#009CDE");
}

function drawRazorpay(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.55, cy + s * 0.85);
  ctx.lineTo(cx + s * 0.15, cy - s);
  ctx.lineTo(cx + s * 0.7, cy - s * 0.35);
  ctx.lineTo(cx + s * 0.05, cy + s * 0.15);
  ctx.lineTo(cx + s * 0.55, cy + s * 0.85);
  ctx.closePath();
  fillStroke(ctx, "#072654", "#3395FF");
}

function drawSquarePay(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  roundedRectPath(ctx, cx - s, cy - s, s * 2, s * 2, s * 0.28);
  fillStroke(ctx, "#1A1A1A", "#000");
  roundedRectPath(ctx, cx - s * 0.42, cy - s * 0.42, s * 0.84, s * 0.84, s * 0.12);
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = Math.max(2.2, s * 0.14);
  ctx.stroke();
}

function drawApplePay(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.arc(cx, cy + s * 0.12, s * 0.72, 0.55, Math.PI * 1.55);
  ctx.arc(cx + s * 0.08, cy - s * 0.15, s * 0.55, Math.PI * 1.15, Math.PI * 1.95, true);
  ctx.fillStyle = "#111";
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx + s * 0.18, cy - s * 0.62, s * 0.22, s * 0.32, 0.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawGooglePay(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  const colors = ["#EA4335", "#FBBC05", "#34A853", "#4285F4"];
  colors.forEach((color, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, s * 0.85, a, a + Math.PI / 2);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  });
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.32, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
}

function drawAdyen(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.arc(cx, cy, s, 0, Math.PI * 2);
  fillStroke(ctx, "#0ABF53", "#088A3C");
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.35, cy + s * 0.28);
  ctx.lineTo(cx, cy - s * 0.42);
  ctx.lineTo(cx + s * 0.35, cy + s * 0.28);
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = Math.max(2.4, s * 0.16);
  ctx.stroke();
}

function drawVisa(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  roundedRectPath(ctx, cx - s * 1.1, cy - s * 0.7, s * 2.2, s * 1.4, s * 0.16);
  fillStroke(ctx, "#1A1F71", "#0F1348");
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.55, cy + s * 0.32);
  ctx.lineTo(cx - s * 0.15, cy - s * 0.35);
  ctx.lineTo(cx + s * 0.22, cy + s * 0.32);
  ctx.lineTo(cx + s * 0.55, cy - s * 0.22);
  ctx.strokeStyle = "#F7B600";
  ctx.lineWidth = Math.max(2.6, s * 0.18);
  ctx.stroke();
}

function drawMastercard(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.arc(cx - s * 0.38, cy, s * 0.62, 0, Math.PI * 2);
  ctx.fillStyle = "#EB001B";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + s * 0.38, cy, s * 0.62, 0, Math.PI * 2);
  ctx.fillStyle = "#F79E1B";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.32, -Math.PI / 2, Math.PI / 2);
  ctx.fillStyle = "#FF5F00";
  ctx.fill();
}

function drawAmazonPay(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.arc(cx, cy + s * 0.05, s * 0.85, 0.25, Math.PI - 0.25);
  ctx.strokeStyle = "#FF9900";
  ctx.lineWidth = Math.max(2.6, s * 0.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.45, cy + s * 0.55);
  ctx.lineTo(cx + s * 0.82, cy + s * 0.15);
  ctx.lineTo(cx + s * 0.55, cy + s * 0.78);
  ctx.fillStyle = "#FF9900";
  ctx.fill();
}

function drawUpi(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  roundedRectPath(ctx, cx - s * 0.95, cy - s * 0.95, s * 1.9, s * 1.9, s * 0.2);
  fillStroke(ctx, "#097939", "#065C2B");
  const cell = s * 0.28;
  for (const dx of [-1, 0, 1]) {
    for (const dy of [-1, 0, 1]) {
      if (Math.abs(dx) + Math.abs(dy) === 0) continue;
      roundedRectPath(ctx, cx + dx * cell - cell * 0.32, cy + dy * cell - cell * 0.32, cell * 0.64, cell * 0.64, 0);
      ctx.fillStyle = dx === 1 && dy === -1 ? "#E97B0E" : "#fff";
      ctx.fill();
    }
  }
}
