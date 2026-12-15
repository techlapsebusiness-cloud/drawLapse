import type { StampKind } from "./types";

export type GroupId = "compute" | "cloud" | "cache" | "database" | "payments";

/** Flat library record. `name` is the tile label; `aliases` cover a shorter common name. */
export type Stamp = {
  id: StampKind;
  name: string;
  group: GroupId;
  aliases?: readonly string[];
};

export type ArchStampItem = { id: StampKind; label: string; aliases?: readonly string[] };
export type ArchStampGroup = { id: GroupId; label: string; items: readonly ArchStampItem[] };

export const GROUP_ORDER: readonly GroupId[] = ["compute", "cloud", "cache", "database", "payments"];

export const GROUP_LABELS: Record<GroupId, string> = {
  compute: "Compute",
  cloud: "Cloud",
  cache: "Cache",
  database: "Database",
  payments: "Payments",
};

export const SKETCH_STAMPS: { id: StampKind; label: string }[] = [
  { id: "db", label: "Database" },
  { id: "queue", label: "Queue" },
  { id: "person", label: "Person" },
  { id: "cloud", label: "Cloud" },
  { id: "hex", label: "Hex" },
];

export const ARCH_REGISTRY: readonly Stamp[] = [
  { id: "client", name: "Client", group: "compute" },
  { id: "laptop", name: "Laptop", group: "compute" },
  { id: "phone", name: "Phone", group: "compute" },
  { id: "cdn", name: "CDN", group: "compute" },
  { id: "gateway", name: "API Gateway", group: "compute", aliases: ["apigw"] },
  { id: "loadBalancer", name: "Load Balancer", group: "compute" },
  { id: "server", name: "Server", group: "compute" },
  { id: "workers", name: "Workers", group: "compute" },
  { id: "function", name: "Function", group: "compute", aliases: ["lambda"] },
  { id: "queue", name: "Queue", group: "compute" },
  { id: "kafka", name: "Kafka", group: "compute" },
  { id: "storage", name: "Storage", group: "compute" },
  { id: "eventBus", name: "Event Bus", group: "compute" },
  { id: "users", name: "Users", group: "compute" },
  { id: "cart", name: "Orders", group: "compute", aliases: ["cart"] },
  { id: "inventory", name: "Inventory", group: "compute" },
  { id: "auth", name: "Auth", group: "compute" },
  { id: "monitor", name: "Monitor", group: "compute" },
  { id: "fcm", name: "FCM", group: "compute", aliases: ["firebase"] },
  { id: "cloud", name: "Cloud", group: "cloud" },
  { id: "aws", name: "AWS", group: "cloud", aliases: ["amazon"] },
  { id: "s3", name: "S3", group: "cloud" },
  { id: "azure", name: "Azure", group: "cloud" },
  { id: "gcp", name: "GCP", group: "cloud", aliases: ["google cloud"] },
  { id: "cloudflare", name: "Cloudflare", group: "cloud" },
  { id: "oracleCloud", name: "Oracle Cloud", group: "cloud", aliases: ["oci"] },
  { id: "digitalOcean", name: "DigitalOcean", group: "cloud" },
  { id: "alibaba", name: "Alibaba", group: "cloud" },
  { id: "cache", name: "Cache", group: "cache" },
  { id: "redis", name: "Redis", group: "cache" },
  { id: "memcached", name: "Memcached", group: "cache", aliases: ["memcache"] },
  { id: "elasticache", name: "ElastiCache", group: "cache" },
  { id: "hazelcast", name: "Hazelcast", group: "cache" },
  { id: "keydb", name: "KeyDB", group: "cache" },
  { id: "db", name: "Database", group: "database" },
  { id: "postgres", name: "Postgres", group: "database", aliases: ["pg", "postgresql"] },
  { id: "mysql", name: "MySQL", group: "database" },
  { id: "mongodb", name: "MongoDB", group: "database", aliases: ["mongo"] },
  { id: "dynamodb", name: "DynamoDB", group: "database", aliases: ["dynamo"] },
  { id: "cassandra", name: "Cassandra", group: "database" },
  { id: "sqlite", name: "SQLite", group: "database" },
  { id: "sqlserver", name: "SQL Server", group: "database", aliases: ["mssql"] },
  { id: "oracleDb", name: "Oracle DB", group: "database" },
  { id: "snowflake", name: "Snowflake", group: "database" },
  { id: "bigquery", name: "BigQuery", group: "database" },
  { id: "cosmosdb", name: "Cosmos DB", group: "database", aliases: ["cosmos"] },
  { id: "elasticsearch", name: "Elasticsearch", group: "database" },
  { id: "neo4j", name: "Neo4j", group: "database" },
  { id: "payment", name: "Payments", group: "payments" },
  { id: "stripe", name: "Stripe", group: "payments" },
  { id: "paypal", name: "PayPal", group: "payments" },
  { id: "razorpay", name: "Razorpay", group: "payments" },
  { id: "square", name: "Square", group: "payments" },
  { id: "applePay", name: "Apple Pay", group: "payments" },
  { id: "googlePay", name: "Google Pay", group: "payments", aliases: ["gpay"] },
  { id: "adyen", name: "Adyen", group: "payments" },
  { id: "visa", name: "Visa", group: "payments" },
  { id: "mastercard", name: "Mastercard", group: "payments" },
  { id: "amazonPay", name: "Amazon Pay", group: "payments" },
  { id: "upi", name: "UPI", group: "payments" },
];

export function archStampGroups(registry: readonly Stamp[] = ARCH_REGISTRY): readonly ArchStampGroup[] {
  return GROUP_ORDER.map((id) => ({
    id,
    label: GROUP_LABELS[id],
    items: registry
      .filter((stamp) => stamp.group === id)
      .map((stamp) => ({ id: stamp.id, label: stamp.name, aliases: stamp.aliases })),
  }));
}

export const ARCH_STAMP_GROUPS: readonly ArchStampGroup[] = archStampGroups();

export const ARCH_STAMPS: ArchStampItem[] = ARCH_STAMP_GROUPS.flatMap((group) => [...group.items]);

/** Placeholder for the library search field. The count is the registry, not a written number. */
export function searchPlaceholder(registry: readonly Stamp[] = ARCH_REGISTRY): string {
  return `Search ${registry.length} components`;
}

/** Name, then group name, then alias, then an in-order subsequence of the name. */
export function stampMatches(stamp: Pick<Stamp, "name" | "group" | "aliases">, query: string): boolean {
  const q = query.toLowerCase();
  if (!q) return true;
  const name = stamp.name.toLowerCase();
  if (name.includes(q) || stamp.group.toLowerCase().includes(q)) return true;
  if (stamp.aliases?.some((alias) => alias.toLowerCase().includes(q))) return true;
  let i = 0;
  for (const char of name) {
    if (char === q[i]) i += 1;
    if (i === q.length) return true;
  }
  return false;
}

/** While a query is active, every group is included and the radial group filter is ignored. */
export function filterArchGroups(query: string, groupFilter: string | null = null): readonly ArchStampGroup[] {
  const q = query.trim();
  const searching = q.length > 0;
  const source =
    !searching && groupFilter ? ARCH_STAMP_GROUPS.filter((group) => group.id === groupFilter) : ARCH_STAMP_GROUPS;
  return source
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        stampMatches({ name: item.label, group: group.id, aliases: item.aliases }, q),
      ),
    }))
    .filter((group) => !searching || group.items.length > 0);
}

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

const EXTERNAL_STAMPS: ReadonlySet<StampKind> = new Set([
  "client",
  "laptop",
  "phone",
  "fcm",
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

/** Clients and outside payment or messaging systems. The only dashed node border. */
export function isExternalStamp(kind: StampKind | undefined): boolean {
  return kind !== undefined && EXTERNAL_STAMPS.has(kind);
}

export function isSketchStamp(kind: StampKind): boolean {
  return SKETCH_STAMPS.some((item) => item.id === kind);
}

export function isArchStamp(kind: StampKind): boolean {
  return ARCH_STAMPS.some((item) => item.id === kind);
}
