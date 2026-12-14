import { config as loadEnv } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
loadEnv({ path: resolve(root, "../.env") });

function csv(value) {
  return (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export const config = {
  port: Number(process.env.PORT || 8787),
  corsOrigins: csv(process.env.CORS_ORIGINS || "http://localhost:5173", "https://api.drawlapse.com"),
  adminOrigin: csv(process.env.ADMIN_ORIGIN || "http://localhost:5175", "https://api.drawlapse.com"),
  databaseUrl: process.env.DATABASE_URL || "",
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID || "drawlapse",
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || "",
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || "",
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || "",
  razorpayPlanId: process.env.RAZORPAY_PLAN_ID || "",
  publicSiteUrl: process.env.PUBLIC_SITE_URL || "http://localhost:5173",
  adminJwtSecret: process.env.ADMIN_JWT_SECRET || "",
  adminCookieSecure: process.env.ADMIN_COOKIE_SECURE === "1",
  proPaise: 29900,
  proAnnualPaise: 299900,
};

export function requireConfig(keys) {
  const missing = keys.filter((key) => !config[key]);
  if (missing.length) {
    throw new Error(`Missing env: ${missing.join(", ")}`);
  }
}
