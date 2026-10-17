import { mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin, PreviewServer, ViteDevServer } from "vite";
import { SITE_ORIGIN } from "./src/site.ts";

const root = dirname(fileURLToPath(import.meta.url));
const contentDir = resolve(root, "src/content/learn");
const outDir = resolve(root, "learn");

export const LEARN_TRACKS = [
  { id: "getting-started", label: "Getting started" },
  { id: "sketch", label: "Sketch" },
  { id: "connectors", label: "Connectors" },
  { id: "architecture", label: "Architecture" },
  { id: "live-replay", label: "Live and replay" },
  { id: "export", label: "Export and files" },
  { id: "extras", label: "Extras" },
] as const;

export type LessonShortcut = { keys: string; action: string };

export type LessonDemo = {
  tier: string;
  trace: string;
  scene: string;
  poster: string;
  alt: string;
  video: string;
  captions: string;
};

export type LessonDoc = {
  title: string;
  slug: string;
  summary: string;
  track: string;
  order: number;
  tags: string[];
  demo: LessonDemo;
  shortcuts: LessonShortcut[];
  next: string;
  bodyHtml: string;
};

export function loadLessons(): LessonDoc[] {
  let names: string[] = [];
  try {
    names = readdirSync(contentDir).filter((name) => name.endsWith(".md"));
  } catch {
    return [];
  }
  return names
    .map((name) => parseLesson(readFileSync(join(contentDir, name), "utf8")))
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
}

export function learnInput(): Record<string, string> {
  writeLearnPages();
  const input: Record<string, string> = {
    learnIndex: join(outDir, "index.html"),
  };
  for (const lesson of loadLessons()) {
    input[`learn-${lesson.slug}`] = join(outDir, `${lesson.slug}.html`);
  }
  return input;
}

export function writeLearnPages(): void {
  mkdirSync(outDir, { recursive: true });
  const lessons = loadLessons();
  const keep = new Set(["index.html", ...lessons.map((lesson) => `${lesson.slug}.html`)]);
  for (const name of readdirSync(outDir)) {
    if (name.endsWith(".html") && !keep.has(name)) unlinkSync(join(outDir, name));
  }
  writeFileSync(join(outDir, "index.html"), indexHtml(lessons));
  for (const lesson of lessons) {
    writeFileSync(join(outDir, `${lesson.slug}.html`), lessonHtml(lesson, lessons));
  }
}

export function learnRoutes(): Plugin {
  return {
    name: "learn-pages",
    buildStart() {
      writeLearnPages();
    },
    configureServer(server) {
      writeLearnPages();
      attachLearnRewrites(server);
      server.watcher.add(contentDir);
      server.watcher.on("change", (file) => {
        if (file.includes("src/content/learn") && file.endsWith(".md")) writeLearnPages();
      });
    },
    configurePreviewServer(server) {
      attachLearnRewrites(server);
    },
  };
}

function attachLearnRewrites(server: ViteDevServer | PreviewServer): void {
  server.middlewares.use((req, _res, next) => {
    if (!req.url) {
      next();
      return;
    }
    const qIndex = req.url.indexOf("?");
    const pathname = qIndex === -1 ? req.url : req.url.slice(0, qIndex);
    const query = qIndex === -1 ? "" : req.url.slice(qIndex);
    if (pathname === "/learn" || pathname === "/learn/") {
      req.url = `/learn/index.html${query}`;
    } else if (pathname.startsWith("/learn/") && !pathname.slice(7).includes(".")) {
      req.url = `${pathname}.html${query}`;
    }
    next();
  });
}

function parseLesson(raw: string): LessonDoc {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match?.[1] || match[2] === undefined) {
    throw new Error("Learn markdown needs YAML frontmatter");
  }
  const fm = parseFrontmatter(match[1]);
  const slug = String(fm.slug ?? "").trim();
  if (!slug) throw new Error("Learn markdown needs a slug");
  const demoRaw = isRecord(fm.demo) ? fm.demo : {};
  return {
    title: String(fm.title ?? slug),
    slug,
    summary: String(fm.summary ?? ""),
    track: String(fm.track ?? "getting-started"),
    order: Number(fm.order ?? 0),
    tags: asStringList(fm.tags),
    demo: {
      tier: String(demoRaw.tier ?? fm.demoTier ?? "C"),
      trace: String(demoRaw.trace ?? fm.demoTrace ?? ""),
      scene: String(demoRaw.scene ?? fm.demoScene ?? ""),
      poster: String(demoRaw.poster ?? fm.poster ?? "/learn/posters/night.svg"),
      alt: String(demoRaw.alt ?? fm.alt ?? ""),
      video: String(demoRaw.video ?? fm.video ?? ""),
      captions: String(demoRaw.captions ?? fm.captions ?? ""),
    },
    shortcuts: parseShortcuts(fm.shortcuts),
    next: String(fm.next ?? ""),
    bodyHtml: mdToHtml(match[2].trim()),
  };
}

export function parseFrontmatter(block: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const lines = block.split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    const nested = line.match(/^([A-Za-z][\w-]*)\s*:\s*$/);
    if (nested?.[1] && lines[i + 1]?.startsWith("  ")) {
      const obj: Record<string, unknown> = {};
      i += 1;
      while (i < lines.length && (lines[i]?.startsWith("  ") ?? false)) {
        const nestedLine = lines[i] ?? "";
        const cut = nestedLine.indexOf(":");
        if (cut !== -1) {
          obj[nestedLine.slice(0, cut).trim()] = parseScalar(nestedLine.slice(cut + 1).trim());
        }
        i += 1;
      }
      out[nested[1]] = obj;
      continue;
    }
    const cut = line.indexOf(":");
    if (cut !== -1) out[line.slice(0, cut).trim()] = parseScalar(line.slice(cut + 1).trim());
    i += 1;
  }
  return out;
}

function parseScalar(raw: string): unknown {
  const value = raw.trim();
  if (!value) return "";
  if (value.startsWith("[") || value.startsWith("{")) {
    try {
      return JSON.parse(value.replace(/'/g, '"'));
    } catch {
      /* keep string */
    }
  }
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  if (value === "null") return null;
  if (value === "true") return true;
  if (value === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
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

function parseShortcuts(value: unknown): LessonShortcut[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => {
      if (typeof item === "string") return [{ keys: item, action: "" }];
      if (isRecord(item) && item.keys) {
        return [{ keys: String(item.keys), action: String(item.action ?? "") }];
      }
      return [];
    });
  }
  if (typeof value !== "string" || !value) return [];
  if (value.includes("|")) {
    return value.split(";").flatMap((part) => {
      const [keys, action] = part.split("|").map((item) => item.trim());
      if (!keys) return [];
      return [{ keys, action: action ?? "" }];
    });
  }
  return asStringList(value).map((keys) => ({ keys, action: "" }));
}

export function mdToHtml(md: string): string {
  const blocks = md.split(/\n{2,}/);
  return blocks
    .map((block) => {
      const lines = block.split("\n");
      if (lines[0]?.startsWith("### ")) return `<h3>${inline(lines[0].slice(4))}</h3>`;
      if (lines[0]?.startsWith("## ")) return `<h2>${inline(lines[0].slice(3))}</h2>`;
      if (lines.every((line) => line.startsWith("- "))) {
        const items = lines.map((line) => `<li>${inline(line.slice(2))}</li>`).join("");
        return `<ul>${items}</ul>`;
      }
      return `<p>${inline(lines.join(" "))}</p>`;
    })
    .join("\n");
}

function inline(text: string): string {
  return escape(text)
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}

export function escape(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function trackLabel(id: string): string {
  return LEARN_TRACKS.find((track) => track.id === id)?.label ?? id;
}

function resolveNext(lesson: LessonDoc, lessons: LessonDoc[]): { slug: string; title: string } {
  if (lesson.next) {
    const named = lessons.find((item) => item.slug === lesson.next);
    if (named) return { slug: named.slug, title: named.title };
  }
  const index = lessons.findIndex((item) => item.slug === lesson.slug);
  const following = lessons[index + 1];
  return following ? { slug: following.slug, title: following.title } : { slug: "", title: "" };
}

function head(title: string, description: string, path: string, canonical: string): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" href="/favicon.ico" sizes="32x32" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="canonical" href="${escape(`${SITE_ORIGIN}${canonical}`)}" />
    <meta name="theme-color" content="#1a1916" />
    <meta name="color-scheme" content="dark" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escape(title)}</title>
    <meta name="description" content="${escape(description)}" />
    <meta property="og:type" content="article" />
    <meta property="og:title" content="${escape(title)}" />
    <meta property="og:description" content="${escape(description)}" />
    <meta property="og:url" content="${escape(`${SITE_ORIGIN}${canonical}`)}" />
    <meta property="og:image" content="${SITE_ORIGIN}/og.png" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escape(title)}" />
    <meta name="twitter:description" content="${escape(description)}" />
    <meta name="twitter:image" content="${SITE_ORIGIN}/og.png" />
    <script type="module" src="${path}"></script>
  </head>`;
}

function indexHtml(lessons: LessonDoc[]): string {
  const data = lessons.map(({ bodyHtml: _body, ...rest }) => rest);
  const groups = LEARN_TRACKS.map((track) => {
    const items = lessons
      .filter((lesson) => lesson.track === track.id)
      .map(
        (lesson) =>
          `<li><a href="/learn/${escape(lesson.slug)}">${escape(lesson.title)}</a><p>${escape(lesson.summary)}</p></li>`,
      )
      .join("");
    if (!items) return "";
    return `<section><h2>${escape(track.label)}</h2><ul>${items}</ul></section>`;
  }).join("");
  return `${head("Learn — drawLapse", "Short lessons on sketching, architecture stamps, live diagrams, and video replay.", "/src/learn/index.tsx", "/learn")}
  <body>
    <div id="root">
      <main>
        <h1>Learn</h1>
        ${groups}
      </main>
    </div>
    <script type="application/json" id="ic-learn-index">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
  </body>
</html>
`;
}

function lessonHtml(lesson: LessonDoc, lessons: LessonDoc[]): string {
  const next = resolveNext(lesson, lessons);
  const payload = {
    ...lesson,
    trackLabel: trackLabel(lesson.track),
    next: next.slug,
    nextTitle: next.title,
  };
  return `${head(`${lesson.title} — drawLapse`, lesson.summary, "/src/learn/lesson.tsx", `/learn/${lesson.slug}`)}
  <body>
    <div id="root">
      <article>
        <p>${escape(trackLabel(lesson.track))}</p>
        <h1>${escape(lesson.title)}</h1>
        ${lesson.bodyHtml}
      </article>
    </div>
    <script type="application/json" id="ic-lesson">${JSON.stringify(payload).replace(/</g, "\\u003c")}</script>
  </body>
</html>
`;
}
