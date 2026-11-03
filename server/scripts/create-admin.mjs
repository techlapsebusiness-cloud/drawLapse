import bcrypt from "bcrypt";
import { config } from "../src/config.js";
import { query, queryOne } from "../src/db.js";

const email = String(process.argv[2] || "")
  .trim()
  .toLowerCase();
const password = String(process.argv[3] || "");

if (!email || !password) {
  console.error("Usage: node scripts/create-admin.mjs <email> <password>");
  process.exit(1);
}
if (password.length < 10) {
  console.error("Password must be at least 10 characters.");
  process.exit(1);
}
if (!config.databaseUrl) {
  console.error("DATABASE_URL is required.");
  process.exit(1);
}

const hash = await bcrypt.hash(password, 12);
const existing = await queryOne("SELECT id FROM admin_users WHERE email = ?", [email]);
if (existing) {
  await query("UPDATE admin_users SET password_hash = ? WHERE id = ?", [hash, existing.id]);
  console.log(`Updated password for ${email}`);
} else {
  await query("INSERT INTO admin_users (email, password_hash) VALUES (?, ?)", [email, hash]);
  console.log(`Created admin ${email}`);
}
process.exit(0);
