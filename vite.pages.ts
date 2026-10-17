import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin, PreviewServer, ViteDevServer } from "vite";
import { escape, parseFrontmatter } from "./vite.learn.ts";
import { policyToHtml } from "./vite.policy.ts";
import { SITE_ORIGIN } from "./src/site.ts";

const root = dirname(fileURLToPath(import.meta.url));
const goContent = resolve(root, "src/content/go");
const legalContent = resolve(root, "src/content/legal");
const goOut = resolve(root, "go");
const legalOut = resolve(root, "legal");

const ROOT_LEGAL = new Set(["privacy", "terms", "refunds", "contact"]);

export type GoCampaign = {
  slug: string;
  title: string;
  h1: string;
  sub: string;
  cta: string;
  bullets: string[];
  stats: string[];
  noindex: boolean;
};

export type LegalDoc = {
  slug: string;
  title: string;
  description: string;
  updated: string;
  summary: string;
  headings: { id: string; text: string }[];
  noindex: boolean;
  bodyHtml: string;
};

export function pagesInput(): Record<string, string> {
  writePages();
  const input: Record<string, string> = {};
  for (const campaign of loadGoCampaigns()) {
    input[`go-${campaign.slug}`] = join(goOut, `${campaign.slug}.html`);
  }
  for (const doc of loadLegalDocs()) {
    input[`legal-${doc.slug}`] = legalHtmlPath(doc.slug);
  }
  return input;
}

export function pagesRoutes(): Plugin {
  return {
    name: "marketing-pages",
    buildStart() {
      writePages();
    },
    configureServer(server) {
      writePages();
      attachPageRewrites(server);
      server.watcher.add(goContent);
      server.watcher.add(legalContent);
      server.watcher.on("change", (file) => {
        if (
          (file.includes("src/content/go") || file.includes("src/content/legal")) &&
          file.endsWith(".md")
        ) {
          writePages();
        }
      });
    },
    configurePreviewServer(server) {
      attachPageRewrites(server);
    },
  };
}

export function loadGoCampaigns(): GoCampaign[] {
  return readMarkdown(goContent).map(parseGo);
}

export function loadLegalDocs(): LegalDoc[] {
  return readMarkdown(legalContent).map(parseLegal);
}

function writePages(): void {
  writeGenerated(goOut, loadGoCampaigns(), (campaign) => [`${campaign.slug}.html`, goHtml(campaign)]);
  writeLegalPages();
}

function legalHtmlPath(slug: string): string {
  return ROOT_LEGAL.has(slug) ? join(root, `${slug}.html`) : join(legalOut, `${slug}.html`);
}

function writeLegalPages(): void {
  mkdirSync(legalOut, { recursive: true });
  const docs = loadLegalDocs();
  const keepNested = new Set(
    docs.filter((doc) => !ROOT_LEGAL.has(doc.slug)).map((doc) => `${doc.slug}.html`),
  );
  for (const name of readdirSync(legalOut)) {
    if (name.endsWith(".html") && !keepNested.has(name)) unlinkSync(join(legalOut, name));
  }
  for (const slug of ROOT_LEGAL) {
    const path = join(root, `${slug}.html`);
    if (!docs.some((doc) => doc.slug === slug) && existsSync(path)) unlinkSync(path);
  }
  for (const doc of docs) {
    writeFileSync(legalHtmlPath(doc.slug), legalHtml(doc));
  }
}

function writeGenerated<T>(
  dir: string,
  items: T[],
  render: (item: T) => [string, string],
): void {
  mkdirSync(dir, { recursive: true });
  const keep = new Set(items.map((item) => render(item)[0]));
  for (const name of readdirSync(dir)) {
    if (name.endsWith(".html") && !keep.has(name)) unlinkSync(join(dir, name));
  }
  for (const item of items) {
    const [name, html] = render(item);
    writeFileSync(join(dir, name), html);
  }
}

function attachPageRewrites(server: ViteDevServer | PreviewServer): void {
  server.middlewares.use((req, _res, next) => {
    if (!req.url) {
      next();
      return;
    }
    const qIndex = req.url.indexOf("?");
    const pathname = qIndex === -1 ? req.url : req.url.slice(0, qIndex);
    const query = qIndex === -1 ? "" : req.url.slice(qIndex);
    const nextPath = rewritePath(pathname);
    if (nextPath) req.url = `${nextPath}${query}`;
    next();
  });
}

function rewritePath(pathname: string): string | null {
  if (pathname === "/privacy" || pathname === "/terms" || pathname === "/refunds" || pathname === "/contact") {
    return `${pathname}.html`;
  }
  if (pathname === "/go" || pathname === "/go/") return "/go/index.html";
  if (pathname.startsWith("/go/") && !pathname.slice(4).includes(".")) return `${pathname}.html`;
  if (pathname === "/legal" || pathname === "/legal/") return "/legal/index.html";
  if (pathname.startsWith("/legal/") && !pathname.slice(7).includes(".")) return `${pathname}.html`;
  return null;
}

function readMarkdown(dir: string): { raw: string; file: string }[] {
  let names: string[] = [];
  try {
    names = readdirSync(dir).filter((name) => name.endsWith(".md"));
  } catch {
    return [];
  }
  return names.map((file) => ({ file, raw: readFileSync(join(dir, file), "utf8") }));
}

function splitMarkdown(raw: string, file: string): { fm: Record<string, unknown>; body: string } {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match?.[1] || match[2] === undefined) {
    throw new Error(`${file} needs YAML frontmatter`);
  }
  return { fm: parseFrontmatter(match[1]), body: match[2].trim() };
}

function parseGo({ raw, file }: { raw: string; file: string }): GoCampaign {
  const { fm } = splitMarkdown(raw, file);
  const slug = String(fm.slug ?? "").trim();
  if (!slug) throw new Error(`${file} needs a slug`);
  return {
    slug,
    title: String(fm.title ?? `${String(fm.h1 ?? slug)} — drawLapse`),
    h1: String(fm.h1 ?? slug),
    sub: String(fm.sub ?? ""),
    cta: String(fm.cta ?? "Open the canvas — free"),
    bullets: asStringList(fm.bullets),
    stats: asStringList(fm.stats),
    noindex: fm.noindex !== false,
  };
}

function parseLegal({ raw, file }: { raw: string; file: string }): LegalDoc {
  const { fm, body } = splitMarkdown(raw, file);
  const slug = String(fm.slug ?? "").trim();
  if (!slug) throw new Error(`${file} needs a slug`);
  const parsed = policyToHtml(body);
  return {
    slug,
    title: String(fm.title ?? slug),
    description: String(fm.description ?? ""),
    updated: String(fm.updated ?? ""),
    summary: String(fm.summary ?? ""),
    headings: parsed.headings,
    noindex: Boolean(fm.noindex),
    bodyHtml: parsed.html,
  };
}

function asStringList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

function jsonScript(id: string, data: unknown): string {
  return `<script type="application/json" id="${id}">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
}

function shell(opts: {
  title: string;
  description: string;
  canonical: string;
  noindex: boolean;
  entry: string;
  body: string;
  data: string;
}): string {
  const robots = opts.noindex
    ? `<meta name="robots" content="noindex,follow" />`
    : "";
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" href="/favicon.ico" sizes="32x32" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="canonical" href="${escape(`${SITE_ORIGIN}${opts.canonical}`)}" />
    ${robots}
    <meta name="theme-color" content="#1a1916" />
    <meta name="color-scheme" content="dark" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escape(opts.title)}</title>
    <meta name="description" content="${escape(opts.description)}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${escape(opts.title)}" />
    <meta property="og:description" content="${escape(opts.description)}" />
    <meta property="og:url" content="${escape(`${SITE_ORIGIN}${opts.canonical}`)}" />
    <meta property="og:image" content="${SITE_ORIGIN}/og.png" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escape(opts.title)}" />
    <meta name="twitter:description" content="${escape(opts.description)}" />
    <meta name="twitter:image" content="${SITE_ORIGIN}/og.png" />
    <script type="module" src="${opts.entry}"></script>
  </head>
  <body>
    <div id="root">${opts.body}</div>
    ${opts.data}
  </body>
</html>
`;
}

function goPath(slug: string): string {
  return `/go/${slug}`;
}

export function legalPath(slug: string): string {
  return ROOT_LEGAL.has(slug) ? `/${slug}` : `/legal/${slug}`;
}

function goHtml(campaign: GoCampaign): string {
  return shell({
    title: campaign.title,
    description: campaign.sub || "PIPELINE_DUMMY",
    canonical: goPath(campaign.slug),
    noindex: true,
    entry: "/src/go/main.tsx",
    body: `<main><p>drawLapse</p><h1>${escape(campaign.h1)}</h1><p>${escape(campaign.sub)}</p></main>`,
    data: jsonScript("ic-go", campaign),
  });
}

function legalHtml(doc: LegalDoc): string {
  const policies = loadLegalDocs()
    .filter((item) => !item.noindex)
    .map((item) => ({ slug: item.slug, title: item.title, href: legalPath(item.slug) }));
  return shell({
    title: `${doc.title} — drawLapse`,
    description: doc.description || doc.summary,
    canonical: legalPath(doc.slug),
    noindex: doc.noindex,
    entry: "/src/legal/main.tsx",
    body: `<main><h1>${escape(doc.title)}</h1><p>${escape(doc.summary)}</p></main>`,
    data: jsonScript("ic-legal", { ...doc, policies }),
  });
}
