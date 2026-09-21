import { copyFileSync, existsSync, renameSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const dist = resolve(root, "../dist");
const index = resolve(dist, "index.html");
const landing = resolve(dist, "landing.html");
const canvas = resolve(dist, "canvas.html");

if (!existsSync(index) || !existsSync(landing)) {
  throw new Error("Run npm run build first. dist/index.html and dist/landing.html are required.");
}

if (!existsSync(canvas)) {
  renameSync(index, canvas);
}

copyFileSync(landing, index);
copyFileSync(landing, resolve(dist, "404.html"));
console.log("Firebase hosting layout: / → landing, /canvas → canvas.html");
