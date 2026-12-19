import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { visualizer } from "rollup-plugin-visualizer";
import { defineConfig, type Plugin, type PreviewServer, type ViteDevServer } from "vite";
import { learnInput, learnRoutes } from "./vite.learn.ts";
import { marketingEngineGuard } from "./vite.marketing-guard.ts";
import { pagesInput, pagesRoutes } from "./vite.pages.ts";
import { seoFiles } from "./vite.seo.ts";

const root = dirname(fileURLToPath(import.meta.url));

function rewriteAppRoutes(req: { url?: string }): void {
  if (!req.url) return;
  const qIndex = req.url.indexOf("?");
  const pathname = qIndex === -1 ? req.url : req.url.slice(0, qIndex);
  const query = qIndex === -1 ? "" : req.url.slice(qIndex);
  if (pathname === "/landing" || pathname === "/landing/") {
    req.url = `/landing.html${query}`;
    return;
  }
  if (
    pathname === "/" ||
    pathname === "/canvas" ||
    pathname === "/canvas/" ||
    /^\/canvas\/[A-Za-z0-9]+$/.test(pathname) ||
    pathname === "/canvases" ||
    pathname === "/canvases/" ||
    /^\/c\/[A-Za-z0-9]+$/.test(pathname)
  ) {
    req.url = `/index.html${query}`;
    return;
  }
  if (/^\/s\/[A-Za-z0-9_-]+$/.test(pathname)) {
    req.url = `/share.html${query}`;
    return;
  }
  if (
    pathname === "/privacy" ||
    pathname === "/terms" ||
    pathname === "/refunds" ||
    pathname === "/contact"
  ) {
    req.url = `${pathname}.html${query}`;
  }
}

function landingRoutes(): Plugin {
  const attach = (server: ViteDevServer | PreviewServer): void => {
    server.middlewares.use((req, _res, next) => {
      rewriteAppRoutes(req);
      next();
    });
  };
  return {
    name: "landing-routes",
    configureServer: attach,
    configurePreviewServer: attach,
  };
}

export default defineConfig({
  plugins: [
    react(),
    landingRoutes(),
    learnRoutes(),
    pagesRoutes(),
    marketingEngineGuard(),
    seoFiles(),
    visualizer({
      filename: "dist/stats.html",
      gzipSize: true,
      open: false,
    }),
  ],
  build: {
    rollupOptions: {
      input: {
        app: resolve(root, "index.html"),
        landing: resolve(root, "landing.html"),
        share: resolve(root, "share.html"),
        ...learnInput(),
        ...pagesInput(),
      },
    },
  },
});
