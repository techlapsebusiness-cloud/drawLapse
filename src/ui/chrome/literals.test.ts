import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import test from "node:test";

const g = globalThis as Record<string, unknown>;
g.window ??= { innerHeight: 900, matchMedia: () => ({ matches: false }) };

const { portVars } = await import("../ports/PortsOverlay.tsx");
const { chromeBottomPx } = await import("./useChrome.ts");

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), "utf8");

function files(dir: URL, out: { path: string; text: string }[] = []): { path: string; text: string }[] {
  for (const name of readdirSync(dir)) {
    const url = new URL(name, dir);
    if (statSync(url).isDirectory()) files(new URL(`${name}/`, dir), out);
    else if (/\.(tsx?|css)$/.test(name) && !name.endsWith(".test.ts")) {
      out.push({ path: url.pathname, text: readFileSync(url, "utf8") });
    }
  }
  return out;
}

test("mech-08: 88px lives only in the --chrome-bottom @property", () => {
  const hits: string[] = [];
  for (const { path, text } of files(new URL("../../", import.meta.url))) {
    text.split("\n").forEach((line, i) => {
      if (/\b88px\b/.test(line)) hits.push(`${path.replace(/.*\/src\//, "src/")}:${i + 1}`);
    });
  }
  assert.deepEqual(hits.filter((h) => !h.startsWith("src/landing/landing.css")), ["src/index.css:4"]);
  assert.doesNotMatch(read("./useChrome.ts"), /\b88\b/);
  assert.equal(chromeBottomPx(), 0);
});

test("uiux-02: icon buttons use an 8px inner radius", () => {
  const css = read("./chrome.module.css");
  const btn = css.match(/\n\.btn \{([^}]*)\}/)?.[1] ?? "";
  assert.match(btn, /border-radius: 8px;/);
});

test("uiux-13: the laser cursor uses the laser red", () => {
  const css = read("../../App.module.css");
  const rule = css.match(/\.viewport\[data-tool="laser"\] \{([^}]*)\}/)?.[1] ?? "";
  assert.match(rule, /fill='%23c0392b'/);
  assert.doesNotMatch(rule, /fill='red'/);
});

test("proj-08: port dot and hit sizes come from ports.ts through CSS variables", () => {
  assert.deepEqual(portVars(false), { "--port-dot": "9px", "--port-hit": "34px" });
  assert.deepEqual(portVars(true), { "--port-dot": "11px", "--port-hit": "44px" });
  const css = read("../ports/ports.module.css");
  assert.doesNotMatch(css, /\b(9|11|17|22|34|44)px\b/);
  assert.match(css, /width: var\(--port-hit\)/);
  assert.match(css, /width: var\(--port-dot\)/);
  assert.match(read("../ports/PortsOverlay.tsx"), /style=\{portVars\(coarse\)\}/);
});
