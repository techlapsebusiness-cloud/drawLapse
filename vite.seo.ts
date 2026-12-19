import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { SITE_ORIGIN } from "./src/site.ts";
import { loadLessons } from "./vite.learn.ts";
import { loadLegalDocs, legalPath } from "./vite.pages.ts";

const root = dirname(fileURLToPath(import.meta.url));

function gitLastmod(file: string): string {
  try {
    const stamp = execSync(`git log -1 --format=%cs -- ${file}`, {
      cwd: root,
      encoding: "utf8",
    }).trim();
    return stamp || today();
  } catch {
    return today();
  }
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function seoFiles(): Plugin {
  return {
    name: "seo-files",
    apply: "build",
    closeBundle() {
      const urls: { loc: string; lastmod: string }[] = [
        { loc: `${SITE_ORIGIN}/landing`, lastmod: gitLastmod("landing.html") },
        { loc: `${SITE_ORIGIN}/learn`, lastmod: gitLastmod("src/content/learn") },
      ];
      for (const lesson of loadLessons()) {
        urls.push({
          loc: `${SITE_ORIGIN}/learn/${lesson.slug}`,
          lastmod: gitLastmod(`src/content/learn/${lesson.slug}.md`),
        });
      }
      for (const doc of loadLegalDocs()) {
        if (doc.noindex) continue;
        urls.push({
          loc: `${SITE_ORIGIN}${legalPath(doc.slug)}`,
          lastmod: gitLastmod(`src/content/legal/${doc.slug}.md`),
        });
      }
      const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (item) => `  <url>
    <loc>${item.loc}</loc>
    <lastmod>${item.lastmod}</lastmod>
  </url>`,
  )
  .join("\n")}
</urlset>
`;
      const robots = `# AI crawlers: GPTBot, ClaudeBot, and PerplexityBot are allowed.
# Blocking them removes drawLapse from those answer surfaces. For a product
# nobody has heard of yet, that is the wrong trade.
User-agent: *
Allow: /

User-agent: GPTBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: PerplexityBot
Allow: /

Disallow: /c
Disallow: /canvas
Disallow: /canvases
Disallow: /go/

Sitemap: ${SITE_ORIGIN}/sitemap.xml
`;
      const dist = resolve(root, "dist");
      writeFileSync(resolve(dist, "sitemap.xml"), sitemap);
      writeFileSync(resolve(dist, "robots.txt"), robots);
    },
  };
}
