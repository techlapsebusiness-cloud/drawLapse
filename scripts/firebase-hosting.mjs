import { copyFileSync, existsSync } from "node:fs";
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
  copyFileSync(index, canvas);
}

copyFileSync(index, resolve(dist, "404.html"));
console.log("Firebase hosting layout: / → dashboard, /c → editor, /landing → landing");
