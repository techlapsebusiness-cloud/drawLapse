import { Reveal } from "../reveal";

const GROUPS = [
  {
    title: "Compute",
    items:
      "Client, Laptop, Phone, CDN, API Gateway, Load Balancer, Server, Workers, Function, Queue, Kafka, Storage, Event Bus, Users, Orders, Inventory, Auth, Monitor, FCM",
  },
  {
    title: "Cloud",
    items: "Cloud, AWS, S3, Azure, GCP, Cloudflare, Oracle Cloud, DigitalOcean, Alibaba",
  },
  {
    title: "Cache",
    items: "Cache, Redis, Memcached, ElastiCache, Hazelcast, KeyDB",
  },
  {
    title: "Database",
    items:
      "Database, Postgres, MySQL, MongoDB, DynamoDB, Cassandra, SQLite, SQL Server, Oracle DB, Snowflake, BigQuery, Cosmos DB, Elasticsearch, Neo4j",
  },
  {
    title: "Payments",
    items:
      "Payments, Stripe, PayPal, Razorpay, Square, Apple Pay, Google Pay, Adyen, Visa, Mastercard, Amazon Pay, UPI",
  },
] as const;

export function ArchStamps() {
  return (
    <section className="section" id="arch">
      <div className="wrap">
        <p className="kicker">Arch</p>
        <h2>60+ components, drawn in-canvas.</h2>
        <p>
          Architecture mode is a click-to-place palette. Provider logos — AWS, Stripe, Postgres, and
          the rest — are drawn by the engine, not loaded as image files. Each kind has its own motion
          on the live layer.
        </p>
        <p>Click a component, then click once to place it.</p>
        <Reveal className="groups">
          {GROUPS.map((group) => (
            <div key={group.title} className="card">
              <h3>{group.title}</h3>
              <p>{group.items}</p>
            </div>
          ))}
        </Reveal>
        <p>
          <a href="/learn/arch-mode">Learn: Architecture mode</a>
          {" · "}
          <a href="/learn/stamp-library">stamp library</a>
        </p>
      </div>
    </section>
  );
}
