import mysql from "mysql2/promise";
import { config } from "./config.js";

function fromUrl(raw) {
  const url = new URL(raw);
  return {
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, "").replace(/\/$/, ""),
  };
}

export const pool = mysql.createPool({
  ...fromUrl(config.databaseUrl || "mysql://root@127.0.0.1:3306/drawlapse"),
  waitForConnections: true,
  connectionLimit: 10,
  namedPlaceholders: true,
  timezone: "Z",
});

export async function query(sql, params) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

export async function queryOne(sql, params) {
  const rows = await query(sql, params);
  return rows[0] ?? null;
}
