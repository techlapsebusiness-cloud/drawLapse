import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const landing = join(root, "src/landing");

const vite = await createServer({
  root,
  server: { middlewareMode: true },
  appType: "custom",
});

try {
  const hero = await vite.ssrLoadModule("/src/engine/heroScene.ts");
  const desktop = hero.buildDesktopHeroDocument();
  const mobile = hero.buildMobileHeroDocument();
  writeFileSync(join(landing, "demo-scene.json"), `${JSON.stringify(desktop, null, 2)}\n`);
  writeFileSync(join(landing, "demo-scene-mobile.json"), `${JSON.stringify(mobile, null, 2)}\n`);
  writeFileSync(
    join(landing, "hero-focus.json"),
    `${JSON.stringify({ desktop: hero.HERO_FOCUS_DESKTOP, mobile: hero.HERO_FOCUS_MOBILE }, null, 2)}\n`,
  );
  console.log(`desktop ${desktop.shapes.length} stamps, ${desktop.connectors.length} arrows`);
  console.log(`mobile ${mobile.shapes.length} stamps, ${mobile.connectors.length} arrows`);
} finally {
  await vite.close();
}
