/**
 * Architecture component registry, reconciled with PROJECT.md "Component library".
 * Pure data: this file imports nothing and nothing imports it yet.
 * `icon` is the drawing key the old stamp renderer used; it is kept so a future
 * component renderer can map the same keys.
 */
export type ComponentGroup = "compute" | "cloud" | "cache" | "database" | "payments";

export type ComponentDef = {
  icon: string;
  name: string;
  group: ComponentGroup;
  aliases?: readonly string[];
};

export const COMPONENT_GROUPS: readonly { id: ComponentGroup; label: string }[] = [
  { id: "compute", label: "Compute" },
  { id: "cloud", label: "Cloud" },
  { id: "cache", label: "Cache" },
  { id: "database", label: "Database" },
  { id: "payments", label: "Payments" },
];

export const COMPONENTS: readonly ComponentDef[] = [
  { icon: "client", name: "Client", group: "compute" },
  { icon: "laptop", name: "Laptop", group: "compute" },
  { icon: "phone", name: "Phone", group: "compute" },
  { icon: "cdn", name: "CDN", group: "compute" },
  { icon: "gateway", name: "API Gateway", group: "compute", aliases: ["apigw"] },
  { icon: "loadBalancer", name: "Load Balancer", group: "compute" },
  { icon: "server", name: "Server", group: "compute" },
  { icon: "workers", name: "Workers", group: "compute" },
  { icon: "function", name: "Function", group: "compute", aliases: ["lambda"] },
  { icon: "queue", name: "Queue", group: "compute" },
  { icon: "kafka", name: "Kafka", group: "compute" },
  { icon: "storage", name: "Storage", group: "compute" },
  { icon: "eventBus", name: "Event Bus", group: "compute" },
  { icon: "users", name: "Users", group: "compute" },
  { icon: "cart", name: "Orders", group: "compute", aliases: ["cart"] },
  { icon: "inventory", name: "Inventory", group: "compute" },
  { icon: "auth", name: "Auth", group: "compute" },
  { icon: "monitor", name: "Monitor", group: "compute" },
  { icon: "fcm", name: "FCM", group: "compute", aliases: ["firebase"] },
  { icon: "cloud", name: "Cloud", group: "cloud" },
  { icon: "aws", name: "AWS", group: "cloud", aliases: ["amazon"] },
  { icon: "s3", name: "S3", group: "cloud" },
  { icon: "azure", name: "Azure", group: "cloud" },
  { icon: "gcp", name: "GCP", group: "cloud", aliases: ["google cloud"] },
  { icon: "cloudflare", name: "Cloudflare", group: "cloud" },
  { icon: "oracleCloud", name: "Oracle Cloud", group: "cloud", aliases: ["oci"] },
  { icon: "digitalOcean", name: "DigitalOcean", group: "cloud" },
  { icon: "alibaba", name: "Alibaba", group: "cloud" },
  { icon: "cache", name: "Cache", group: "cache" },
  { icon: "redis", name: "Redis", group: "cache" },
  { icon: "memcached", name: "Memcached", group: "cache", aliases: ["memcache"] },
  { icon: "elasticache", name: "ElastiCache", group: "cache" },
  { icon: "hazelcast", name: "Hazelcast", group: "cache" },
  { icon: "keydb", name: "KeyDB", group: "cache" },
  { icon: "db", name: "Database", group: "database" },
  { icon: "postgres", name: "Postgres", group: "database", aliases: ["pg", "postgresql"] },
  { icon: "mysql", name: "MySQL", group: "database" },
  { icon: "mongodb", name: "MongoDB", group: "database", aliases: ["mongo"] },
  { icon: "dynamodb", name: "DynamoDB", group: "database", aliases: ["dynamo"] },
  { icon: "cassandra", name: "Cassandra", group: "database" },
  { icon: "sqlite", name: "SQLite", group: "database" },
  { icon: "sqlserver", name: "SQL Server", group: "database", aliases: ["mssql"] },
  { icon: "oracleDb", name: "Oracle DB", group: "database" },
  { icon: "snowflake", name: "Snowflake", group: "database" },
  { icon: "bigquery", name: "BigQuery", group: "database" },
  { icon: "cosmosdb", name: "Cosmos DB", group: "database", aliases: ["cosmos"] },
  { icon: "elasticsearch", name: "Elasticsearch", group: "database" },
  { icon: "neo4j", name: "Neo4j", group: "database" },
  { icon: "payment", name: "Payments", group: "payments" },
  { icon: "stripe", name: "Stripe", group: "payments" },
  { icon: "paypal", name: "PayPal", group: "payments" },
  { icon: "razorpay", name: "Razorpay", group: "payments" },
  { icon: "square", name: "Square", group: "payments" },
  { icon: "applePay", name: "Apple Pay", group: "payments" },
  { icon: "googlePay", name: "Google Pay", group: "payments", aliases: ["gpay"] },
  { icon: "adyen", name: "Adyen", group: "payments" },
  { icon: "visa", name: "Visa", group: "payments" },
  { icon: "mastercard", name: "Mastercard", group: "payments" },
  { icon: "amazonPay", name: "Amazon Pay", group: "payments" },
  { icon: "upi", name: "UPI", group: "payments" },
];
