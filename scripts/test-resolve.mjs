/**
 * The engine uses bundler-style extensionless imports ("./geom"), which Node's ESM
 * resolver rejects. This hook appends ".ts" for relative specifiers that resolve to a
 * real file, so engine modules can be unit tested under `node --test` without a bundler.
 *
 * CSS modules are stubbed, and TSX is transpiled, so a panel render test can import
 * React components without Vite.
 */
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const CSS_STUB = "export default new Proxy({}, { get: (_target, key) => String(key) });\n";

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".css")) {
      return { format: "module", shortCircuit: true, source: CSS_STUB };
    }
    if (url.endsWith(".tsx")) {
      const source = readFileSync(fileURLToPath(url), "utf8");
      const out = ts.transpileModule(source, {
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
          verbatimModuleSyntax: true,
        },
        fileName: url,
      });
      return { format: "module", shortCircuit: true, source: out.outputText };
    }
    return nextLoad(url, context);
  },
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
