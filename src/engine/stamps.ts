import type { StampKind } from "./types";

export const ARCH_STAMP_MIME = "application/x-ic-arch-stamp";

export type ArchStampItem = { id: StampKind; label: string };
export type ArchStampGroup = { id: string; label: string; items: readonly ArchStampItem[] };

export const SKETCH_STAMPS: { id: StampKind; label: string }[] = [
  { id: "db", label: "Database" },
  { id: "queue", label: "Queue" },
  { id: "person", label: "Person" },
  { id: "cloud", label: "Cloud" },
  { id: "hex", label: "Hex" },
];

export const ARCH_STAMP_GROUPS: readonly ArchStampGroup[] = [
  {
    id: "compute",
    label: "Compute",
    items: [
      { id: "client", label: "Client" },
      { id: "laptop", label: "Laptop" },
      { id: "phone", label: "Phone" },
      { id: "cdn", label: "CDN" },
      { id: "gateway", label: "API Gateway" },
      { id: "loadBalancer", label: "Load Balancer" },
      { id: "server", label: "Server" },
      { id: "workers", label: "Workers" },
      { id: "function", label: "Function" },
      { id: "queue", label: "Queue" },
      { id: "kafka", label: "Kafka" },
      { id: "storage", label: "Storage" },
      { id: "eventBus", label: "Event Bus" },
      { id: "users", label: "Users" },
      { id: "cart", label: "Orders" },
      { id: "inventory", label: "Inventory" },
      { id: "auth", label: "Auth" },
      { id: "monitor", label: "Monitor" },
      { id: "fcm", label: "FCM" },
    ],
  },
  {
    id: "cloud",
    label: "Cloud",
    items: [
      { id: "cloud", label: "Cloud" },
      { id: "aws", label: "AWS" },
      { id: "s3", label: "S3" },
      { id: "azure", label: "Azure" },
      { id: "gcp", label: "GCP" },
      { id: "cloudflare", label: "Cloudflare" },
      { id: "oracleCloud", label: "Oracle Cloud" },
      { id: "digitalOcean", label: "DigitalOcean" },
      { id: "alibaba", label: "Alibaba" },
    ],
  },
  {
    id: "cache",
    label: "Cache",
    items: [
      { id: "cache", label: "Cache" },
      { id: "redis", label: "Redis" },
      { id: "memcached", label: "Memcached" },
      { id: "elasticache", label: "ElastiCache" },
      { id: "hazelcast", label: "Hazelcast" },
      { id: "keydb", label: "KeyDB" },
    ],
  },
  {
    id: "database",
    label: "Database",
    items: [
      { id: "db", label: "Database" },
      { id: "postgres", label: "Postgres" },
      { id: "mysql", label: "MySQL" },
      { id: "mongodb", label: "MongoDB" },
      { id: "dynamodb", label: "DynamoDB" },
      { id: "cassandra", label: "Cassandra" },
      { id: "sqlite", label: "SQLite" },
      { id: "sqlserver", label: "SQL Server" },
      { id: "oracleDb", label: "Oracle DB" },
      { id: "snowflake", label: "Snowflake" },
      { id: "bigquery", label: "BigQuery" },
      { id: "cosmosdb", label: "Cosmos DB" },
      { id: "elasticsearch", label: "Elasticsearch" },
      { id: "neo4j", label: "Neo4j" },
    ],
  },
  {
    id: "payments",
    label: "Payments",
    items: [
      { id: "payment", label: "Payments" },
      { id: "stripe", label: "Stripe" },
      { id: "paypal", label: "PayPal" },
      { id: "razorpay", label: "Razorpay" },
      { id: "square", label: "Square" },
      { id: "applePay", label: "Apple Pay" },
      { id: "googlePay", label: "Google Pay" },
      { id: "adyen", label: "Adyen" },
      { id: "visa", label: "Visa" },
      { id: "mastercard", label: "Mastercard" },
      { id: "amazonPay", label: "Amazon Pay" },
      { id: "upi", label: "UPI" },
    ],
  },
];

export const ARCH_STAMPS: ArchStampItem[] = ARCH_STAMP_GROUPS.flatMap((group) => [...group.items]);

const ALL_KINDS = new Set<string>([
  ...SKETCH_STAMPS.map((item) => item.id),
  ...ARCH_STAMPS.map((item) => item.id),
]);

const LABELS = new Map<StampKind, string>([
  ...SKETCH_STAMPS.map((item) => [item.id, item.label] as const),
  ...ARCH_STAMPS.map((item) => [item.id, item.label] as const),
]);

export function isStampKind(value: string | undefined): value is StampKind {
  return Boolean(value && ALL_KINDS.has(value));
}

export function resolveStampKind(value: string | undefined, fallback: StampKind = "hex"): StampKind {
  return isStampKind(value) ? value : fallback;
}

export function stampLabel(kind: StampKind | undefined): string {
  if (!kind) return "Service";
  return LABELS.get(kind) ?? "Service";
}

export function isSketchStamp(kind: StampKind): boolean {
  return SKETCH_STAMPS.some((item) => item.id === kind);
}

export function isArchStamp(kind: StampKind): boolean {
  return ARCH_STAMPS.some((item) => item.id === kind);
}
