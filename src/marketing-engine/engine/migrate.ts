import type { CanvasDocument } from "./persist";

/**
 * Current on-disk document version.
 *
 * Bump this only when a document needs *rewriting* to stay readable, and add a matching
 * step to MIGRATIONS. Adding a new optional field does not need a bump: old documents
 * simply read it as undefined, and bumping would make older app builds reject documents
 * they could otherwise open.
 */
export const SCHEMA_VERSION = 3;

/** The oldest version this build can read. Nothing has been dropped yet. */
export const MIN_SCHEMA_VERSION = 1;

/**
 * A document in transit. Migrations run on values that have already been loosely
 * normalized but whose fields may still carry shapes from an older schema, so they are
 * read through `unknown` rather than the current element types.
 */
type RawDoc = {
  version: number;
  name: string;
  camera: { x: number; y: number; scale: number };
  strokes: Record<string, unknown>[];
  shapes: Record<string, unknown>[];
  connectors: Record<string, unknown>[];
};

type Migration = {
  /** Version this step produces. Steps must be listed in ascending order. */
  to: number;
  describe: string;
  apply: (doc: RawDoc) => void;
};

const MIGRATIONS: Migration[] = [
  {
    to: 2,
    describe: 'route "orthogonal" renamed to "z"',
    apply: (doc) => {
      for (const connector of doc.connectors) {
        if (connector.route === "orthogonal") connector.route = "z";
      }
      for (const shape of doc.shapes) {
        if (shape.kind === "arrow" && shape.route === "orthogonal") shape.route = "z";
      }
    },
  },
  {
    to: 3,
    describe: "hand-drawn jitter fields removed; diagrams render exact",
    apply: (doc) => {
      for (const shape of doc.shapes) {
        delete shape.fillHatch;
        delete shape.seed;
      }
      for (const connector of doc.connectors) {
        delete connector.seed;
      }
    },
  },
];

/** Thrown when a document was written by a newer build than this one. */
export class FutureDocumentError extends Error {
  readonly version: number;

  constructor(version: number) {
    super(`Document version ${version} is newer than this app understands (${SCHEMA_VERSION}).`);
    this.name = "FutureDocumentError";
    this.version = version;
  }
}

/** Thrown when the value is not recognisable as a canvas document at all. */
export class InvalidDocumentError extends Error {
  constructor(message = "Not a canvas document") {
    super(message);
    this.name = "InvalidDocumentError";
  }
}

function asArray(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
}

function asCamera(value: unknown): RawDoc["camera"] {
  const camera = (value ?? {}) as Record<string, unknown>;
  const x = Number(camera.x);
  const y = Number(camera.y);
  const scale = Number(camera.scale);
  return {
    x: Number.isFinite(x) ? x : 0,
    y: Number.isFinite(y) ? y : 0,
    scale: Number.isFinite(scale) && scale > 0 ? scale : 1,
  };
}

function normalize(input: unknown): RawDoc {
  if (!input || typeof input !== "object") throw new InvalidDocumentError();
  const doc = input as Record<string, unknown>;
  const hasContent = ["strokes", "shapes", "connectors"].some((key) => Array.isArray(doc[key]));
  if (!hasContent) throw new InvalidDocumentError();
  const version = Number(doc.version);
  return {
    // Pre-versioning documents and hand-written files are treated as the oldest schema.
    version: Number.isFinite(version) && version >= 1 ? Math.floor(version) : MIN_SCHEMA_VERSION,
    name: typeof doc.name === "string" && doc.name ? doc.name : "untitled",
    camera: asCamera(doc.camera),
    strokes: asArray(doc.strokes),
    shapes: asArray(doc.shapes),
    connectors: asArray(doc.connectors),
  };
}

/**
 * Bring a stored or imported document up to the current schema, mutating the elements in
 * place. Throws FutureDocumentError if the document is newer than this build, so callers
 * can keep it rather than silently replacing it.
 */
export function migrateDocument(input: unknown): CanvasDocument {
  const doc = normalize(input);
  if (doc.version > SCHEMA_VERSION) throw new FutureDocumentError(doc.version);
  for (const migration of MIGRATIONS) {
    if (doc.version >= migration.to) continue;
    migration.apply(doc);
    doc.version = migration.to;
  }
  doc.version = SCHEMA_VERSION;
  return doc as unknown as CanvasDocument;
}

/** Which migration steps a stored document still needs. Used by tests and diagnostics. */
export function pendingMigrations(version: number): string[] {
  return MIGRATIONS.filter((m) => version < m.to).map((m) => `v${m.to}: ${m.describe}`);
}
