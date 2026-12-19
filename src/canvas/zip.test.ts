import assert from "node:assert/strict";
import test from "node:test";
import { zipStore } from "./zip.ts";

test("a stored zip starts with a local header and ends with the directory", () => {
  const bytes = zipStore([{ name: "a.json", data: new TextEncoder().encode("{\"version\":1}") }]);
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.equal(bytes[bytes.length - 22], 0x50);
  assert.equal(bytes[bytes.length - 21], 0x4b);
  assert.equal(bytes[bytes.length - 20], 0x05);
  assert.equal(bytes[bytes.length - 19], 0x06);
});
