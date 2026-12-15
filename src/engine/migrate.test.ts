import assert from "node:assert/strict";
import { test } from "node:test";

import {
  FutureDocumentError,
  InvalidDocumentError,
  MIN_SCHEMA_VERSION,
  SCHEMA_VERSION,
  migrateDocument,
  pendingMigrations,
} from "./migrate";

function v1Doc(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    version: 1,
    name: "old",
    camera: { x: 10, y: 20, scale: 2 },
    strokes: [],
    shapes: [],
    connectors: [],
    ...extra,
  };
}

test("a v1 document migrates to the current version", () => {
  const doc = migrateDocument(v1Doc());
  assert.equal(doc.version, SCHEMA_VERSION);
  assert.equal(doc.name, "old");
  assert.deepEqual(doc.camera, { x: 10, y: 20, scale: 2 });
});

test('v1 "orthogonal" routes become "z"', () => {
  const doc = migrateDocument(
    v1Doc({
      connectors: [{ id: "c1", route: "orthogonal" }, { id: "c2", route: "curve" }],
      shapes: [
        { id: "s1", kind: "arrow", route: "orthogonal" },
        { id: "s2", kind: "rect", route: "orthogonal" },
      ],
    }),
  );
  assert.equal(doc.connectors[0]?.route, "z");
  assert.equal(doc.connectors[1]?.route, "curve");
  assert.equal(doc.shapes[0]?.route, "z");
  // Only arrows carry a route; other shapes are left untouched.
  assert.equal((doc.shapes[1] as { route?: string }).route, "orthogonal");
});

test("a current-version document passes through unchanged", () => {
  const input = v1Doc({ version: SCHEMA_VERSION, connectors: [{ id: "c", route: "orthogonal" }] });
  const doc = migrateDocument(input);
  // Already current, so the v2 step must not run again.
  assert.equal(doc.connectors[0]?.route, "orthogonal");
});

test("a missing version is treated as the oldest schema", () => {
  const doc = migrateDocument({ strokes: [], shapes: [], connectors: [{ route: "orthogonal" }] });
  assert.equal(doc.version, SCHEMA_VERSION);
  assert.equal(doc.connectors[0]?.route, "z");
});

test("a newer document is refused rather than downgraded", () => {
  assert.throws(
    () => migrateDocument(v1Doc({ version: SCHEMA_VERSION + 1 })),
    (err: unknown) => err instanceof FutureDocumentError && err.version === SCHEMA_VERSION + 1,
  );
});

test("non-documents are rejected", () => {
  for (const bad of [null, 7, "{}", {}, { version: 1 }, { hello: "world" }]) {
    assert.throws(() => migrateDocument(bad), InvalidDocumentError);
  }
});

test("missing and malformed fields are normalized", () => {
  const doc = migrateDocument({ shapes: [{ id: "s" }], camera: { x: "nope", scale: 0 } });
  assert.equal(doc.name, "untitled");
  assert.deepEqual(doc.camera, { x: 0, y: 0, scale: 1 });
  assert.deepEqual(doc.strokes, []);
  assert.deepEqual(doc.connectors, []);
  assert.equal(doc.shapes.length, 1);
});

test("a pre-crisp document drops hatch and jitter fields", () => {
  const doc = migrateDocument(
    v1Doc({
      version: 2,
      shapes: [{ id: "s", fillHatch: "hachure", seed: 4 }],
      connectors: [{ id: "c", seed: 9, route: "z" }],
    }),
  );
  assert.equal(doc.version, SCHEMA_VERSION);
  assert.equal("fillHatch" in (doc.shapes[0] ?? {}), false);
  assert.equal("seed" in (doc.shapes[0] ?? {}), false);
  assert.equal("seed" in (doc.connectors[0] ?? {}), false);
});

test("pendingMigrations reports steps for old documents only", () => {
  assert.equal(pendingMigrations(SCHEMA_VERSION).length, 0);
  assert.ok(pendingMigrations(MIN_SCHEMA_VERSION).length > 0);
});
