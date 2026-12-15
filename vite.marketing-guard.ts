import type { Plugin } from "vite";

const BANNED = ["perfect-freehand", "elkjs"] as const;

type Chunk = {
  type: "chunk";
  fileName: string;
  name: string;
  isEntry: boolean;
  imports: string[];
  moduleIds: string[];
  facadeModuleId: string | null;
};

function isChunk(item: unknown): item is Chunk {
  if (!item || typeof item !== "object" || !("type" in item)) return false;
  return (item as { type: unknown }).type === "chunk";
}

function isMarketingEntry(chunk: Chunk): boolean {
  if (!chunk.isEntry) return false;
  if (/^(landing|learn|go-|legal-)/.test(chunk.name)) return true;
  const facade = chunk.facadeModuleId?.replaceAll("\\", "/") ?? "";
  return (
    facade.endsWith("/landing.html") ||
    facade.includes("/src/landing/") ||
    facade.includes("/src/learn/") ||
    facade.includes("/src/go/") ||
    facade.includes("/src/legal/")
  );
}

function bannedIn(id: string): string | null {
  const norm = id.replaceAll("\\", "/");
  for (const pkg of BANNED) {
    if (norm.includes(`/node_modules/${pkg}/`) || norm.endsWith(`/node_modules/${pkg}`)) {
      return pkg;
    }
  }
  if (norm.includes("/src/engine/")) return "src/engine";
  if (norm.includes("/src/marketing-engine/")) return "src/marketing-engine";
  return null;
}

function walkStatic(entry: Chunk, chunks: Map<string, Chunk>): string[] {
  const hits: string[] = [];
  const seen = new Set<string>();
  const stack = [entry.fileName];
  while (stack.length) {
    const fileName = stack.pop();
    if (!fileName || seen.has(fileName)) continue;
    seen.add(fileName);
    const chunk = chunks.get(fileName);
    if (!chunk) continue;
    for (const id of chunk.moduleIds) {
      const banned = bannedIn(id);
      if (banned) hits.push(`${entry.name} static graph includes ${banned} via ${fileName} (${id})`);
    }
    for (const imported of chunk.imports) stack.push(imported);
  }
  return hits;
}

export function marketingEngineGuard(): Plugin {
  return {
    name: "marketing-engine-guard",
    apply: "build",
    generateBundle(_options, bundle) {
      const chunks = new Map<string, Chunk>();
      for (const item of Object.values(bundle)) {
        if (isChunk(item)) chunks.set(item.fileName, item);
      }
      const hits: string[] = [];
      for (const chunk of chunks.values()) {
        if (!isMarketingEntry(chunk)) continue;
        hits.push(...walkStatic(chunk, chunks));
      }
      if (hits.length) {
        throw new Error(
          `Marketing bundles must not statically import the canvas engine or banned packages.\n${hits.join("\n")}`,
        );
      }
    },
  };
}
