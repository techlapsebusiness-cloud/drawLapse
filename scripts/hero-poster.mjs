import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer as createNet } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public");
const PAPER = "#1a1916";
const POSTER_T = 4200;

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter((path) => typeof path === "string" && path.length > 0);

function chromePath() {
  const found = CHROME_CANDIDATES.find((path) => existsSync(path));
  if (!found) throw new Error("Chrome/Chromium not found. Set CHROME_PATH.");
  return found;
}

function listenPort() {
  return new Promise((resolve, reject) => {
    const server = createNet();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      server.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

async function waitFor(url, ms = 25000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status === 404) return;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`timed out waiting for ${url}`);
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.next = 1;
    this.pending = new Map();
    this.eventWaiters = new Map();
    this.ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id != null) {
        const wait = this.pending.get(msg.id);
        if (!wait) return;
        this.pending.delete(msg.id);
        if (msg.error) wait.reject(new Error(msg.error.message ?? JSON.stringify(msg.error)));
        else wait.resolve(msg.result);
        return;
      }
      const waiters = this.eventWaiters.get(msg.method);
      if (!waiters?.length) return;
      this.eventWaiters.delete(msg.method);
      for (const wait of waiters) wait(msg.params);
    });
  }

  send(method, params = {}) {
    const id = this.next++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  once(method) {
    return new Promise((resolve) => {
      const list = this.eventWaiters.get(method) ?? [];
      list.push(resolve);
      this.eventWaiters.set(method, list);
    });
  }

  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      const info = result.exceptionDetails.exception?.description ?? result.exceptionDetails.text;
      throw new Error(info ?? "Runtime.evaluate failed");
    }
    return result.result?.value;
  }
}

const RENDER = `(async ({ compact, w, h }) => {
  const persist = await import("/src/engine/persist.ts");
  const hero = await import("/src/engine/heroScene.ts");
  const cam = await import("/src/engine/camera.ts");
  const pf = await import("/src/engine/pathFocus.ts");
  const { paintScene } = await import("/src/engine/render.ts");
  const live = await import("/src/engine/live.ts");
  const { scene } = await import("/src/engine/scene.ts");
  persist.applyDocument(compact ? hero.buildMobileHeroDocument() : hero.buildDesktopHeroDocument());
  pf.setPathFocusIds(compact ? hero.HERO_FOCUS_MOBILE : hero.HERO_FOCUS_DESKTOP);
  cam.fitToContent(w, h, compact ? 20 : 48);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2d context");
  ctx.fillStyle = ${JSON.stringify(PAPER)};
  ctx.fillRect(0, 0, w, h);
  paintScene(ctx, {
    camera: scene.camera,
    viewWidth: w,
    viewHeight: h,
    pixelRatio: 1,
    grid: false,
    selection: false,
  });
  ctx.save();
  ctx.translate(scene.camera.x, scene.camera.y);
  ctx.scale(scene.camera.scale, scene.camera.scale);
  live.drawLive(ctx, ${POSTER_T});
  ctx.restore();
  return canvas.toDataURL("image/webp", 0.86);
})`;

function writeWebp(path, dataUrl) {
  const comma = String(dataUrl).indexOf(",");
  if (comma < 0) throw new Error(`expected data url for ${path}`);
  writeFileSync(path, Buffer.from(String(dataUrl).slice(comma + 1), "base64"));
  console.log(`wrote ${path}`);
}

const vitePort = await listenPort();
const debugPort = await listenPort();
const userData = mkdtempSync(join(tmpdir(), "hero-poster-"));
const vite = await createServer({
  root,
  server: { port: vitePort, strictPort: true, host: "127.0.0.1" },
});
await vite.listen();

const chrome = spawn(
  chromePath(),
  [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--hide-scrollbars",
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userData}`,
    "about:blank",
  ],
  { stdio: "pipe" },
);

try {
  await waitFor(`http://127.0.0.1:${vitePort}/landing.html`);
  await waitFor(`http://127.0.0.1:${debugPort}/json/version`);
  const targets = await fetch(`http://127.0.0.1:${debugPort}/json/list`).then((r) => r.json());
  const target = targets.find((item) => item.type === "page") ?? targets[0];
  if (!target?.webSocketDebuggerUrl) throw new Error("chrome has no page target");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  const page = new Cdp(ws);
  await page.send("Runtime.enable");
  await page.send("Page.enable");
  await page.send("Page.addScriptToEvaluateOnNewDocument", {
    source: "try { sessionStorage.setItem('ic-canvas-open','1'); } catch {}",
  });
  const loaded = page.once("Page.loadEventFired");
  await page.send("Page.navigate", { url: `http://127.0.0.1:${vitePort}/canvas` });
  await loaded;
  await page.evaluate("new Promise((r) => setTimeout(r, 900))");
  const desktop = await page.evaluate(`${RENDER}({ compact: false, w: 1920, h: 1080 })`);
  const mobile = await page.evaluate(`${RENDER}({ compact: true, w: 1170, h: 658 })`);
  mkdirSync(outDir, { recursive: true });
  writeWebp(join(outDir, "hero-poster.webp"), desktop);
  writeWebp(join(outDir, "hero-poster-mobile.webp"), mobile);
  ws.close();
} finally {
  chrome.kill("SIGKILL");
  await vite.close();
}
