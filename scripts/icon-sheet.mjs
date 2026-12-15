import { mkdirSync, writeFileSync } from "node:fs";
import { ICONS, ICON_STROKE, ICON_VIEWBOX } from "../src/assets/icons/icons.ts";

const cells = Object.entries(ICONS)
  .map(
    ([name, d]) => `<figure>
  <svg viewBox="${ICON_VIEWBOX}" width="48" height="48"><path d="${d}" fill="none" stroke="currentColor" stroke-width="${ICON_STROKE}" stroke-linecap="round" stroke-linejoin="round"/></svg>
  <figcaption>${name}</figcaption>
</figure>`,
  )
  .join("\n");

const html = `<!doctype html>
<meta charset="utf-8" />
<title>drawLapse icon sheet</title>
<style>
  body { margin: 24px; background: #1a1916; color: #f0ece4; font: 11px/1.3 "IBM Plex Mono", ui-monospace, monospace; }
  main { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 12px; }
  figure { margin: 0; padding: 12px 4px; display: grid; justify-items: center; gap: 8px; border: 1px solid #3a3833; border-radius: 8px; }
</style>
<h1>${Object.keys(ICONS).length} icons · ${ICON_VIEWBOX} · ${ICON_STROKE}px outline · no fill</h1>
<main>
${cells}
</main>
`;

mkdirSync(new URL("../docs/", import.meta.url), { recursive: true });
writeFileSync(new URL("../docs/icon-sheet.html", import.meta.url), html);
console.log(`wrote docs/icon-sheet.html with ${Object.keys(ICONS).length} icons`);
