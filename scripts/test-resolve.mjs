/**
 * The engine uses bundler-style extensionless imports ("./geom"), which Node's ESM
 * resolver rejects. This hook appends ".ts" for relative specifiers that resolve to a
 * real file, so engine modules can be unit tested under `node --test` without a bundler.
 */
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@excalidraw/laser-pointer") {
      return nextResolve(new URL("./laser-pointer-stub.mjs", import.meta.url).href, context);
    }
    if (specifier.startsWith(".") && !/\.[cm]?[jt]sx?$|\.json$/i.test(specifier)) {
      const parent = context.parentURL;
      if (parent) {
        for (const suffix of [".ts", ".tsx", "/index.ts"]) {
          const candidate = new URL(specifier + suffix, parent);
          if (existsSync(fileURLToPath(candidate))) {
            return nextResolve(specifier + suffix, context);
          }
        }
      }
    }
    return nextResolve(specifier, context);
  },
});
