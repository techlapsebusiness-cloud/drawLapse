// Fails when anything removed by the pencil-and-eraser reset reappears outside the attic.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const PATTERNS = [
  /\broughjs\b/,
  /\brough\./,
  /roughness/,
  /bowing/,
  /\bseed\b/,
  /Excalifont/,
  /Virgil/,
  /streamline/,
  /stabilis/,
  /stabiliz/,
  /recognis|recogniz/,
  /detectShape/,
  /hachure/,
  /radial|RadialToolbar|fitRing|PUCK_R|canRadial/,
  /BottomBar|chrome-bottom|MoreMenu|SketchPanel|SelectionBar/,
];

const SKIP = [/^src\/_attic\//, /^docs\//, /(^|\/)_attic\//, /^src\/marketing-engine\//, /^scripts\/check-removed\.mjs$/];

/** Protected files (landing, legal) whose wording only collides with a pattern. */
const ALLOW = [
  { file: "src/landing/landing.css", text: "radial-gradient(" },
  { file: "src/content/legal/privacy.md", text: "To recognise you" },
];

const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter((f) => f && !SKIP.some((re) => re.test(f)));

const hits = [];
for (const file of files) {
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  if (text.includes("\0")) continue;
  text.split("\n").forEach((line, i) => {
    let rest = line;
    for (const a of ALLOW) if (a.file === file) rest = rest.split(a.text).join("");
    if (PATTERNS.some((re) => re.test(rest))) hits.push(`${file}:${i + 1}: ${line.trim().slice(0, 140)}`);
  });
}

if (hits.length) {
  console.error(`Removed features referenced outside src/_attic and docs (${hits.length}):`);
  for (const h of hits) console.error(`  ${h}`);
  process.exit(1);
}
console.log(`check-removed: ${files.length} files clean`);
