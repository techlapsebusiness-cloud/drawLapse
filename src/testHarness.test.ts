import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
  scripts: Record<string, string>;
};

test("npm test runs every src test file and the server tests", () => {
  assert.match(pkg.scripts["test:src"] ?? "", /--test 'src\/\*\*\/\*\.test\.ts'/);
  assert.match(pkg.scripts["test:server"] ?? "", /server\/src\/lib\.test\.js/);
  assert.match(pkg.scripts.test ?? "", /test:src/);
  assert.match(pkg.scripts.test ?? "", /test:server/);
});
