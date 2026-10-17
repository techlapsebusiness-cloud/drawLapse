import { internDocumentImages } from "./imageIntern";
import {
  blobFromDataUrl,
  dataUrlFromBlob,
  getImageBlob,
  pruneImageCache,
  rememberImageBlob,
} from "./images";
import { buildStarterDocument, isLegacyStarter } from "./starter";
import { resetHistory } from "./history";
import { adoptIntoFrames } from "./layout";
import { markCameraChanged, markPaperDirty, markSelectionChanged, markWetDirty, scene } from "./scene";
import { clearPathFocus } from "./pathFocus";
import type { Camera, Connector, Shape, Stroke } from "./types";

const STARTER_KEY = "ic-starter-seeded";

export const SCHEMA_VERSION = 1;

export type CanvasDocument = {
  version: number;
  name: string;
  camera: Camera;
  strokes: Stroke[];
  shapes: Shape[];
  connectors: Connector[];
};

const DB_NAME = "infinite-canvas";
const STORE = "docs";
const BLOB_STORE = "images";
const AUTOSAVE_KEY = "autosave";
const DB_VERSION = 2;

let docName = "untitled";
let dirty = false;
let persistEpoch = 0;
const listeners = new Set<() => void>();
let saveTimer = 0;
let dbPromise: Promise<IDBDatabase> | null = null;
let idbOpenCount = 0;
let saving = false;
let saveAgain = false;
let lastSaveMs = 0;
let lifecycleBound = false;

export function getPersistStats(): {
  lastSaveMs: number;
  saving: boolean;
  idbOpenCount: number;
  dirty: boolean;
} {
  return { lastSaveMs, saving, idbOpenCount, dirty };
}

function bump(): void {
  persistEpoch += 1;
  for (const listener of listeners) listener();
}

export function getDocName(): string {
  return docName;
}

export function isDocDirty(): boolean {
  return dirty;
}

export function getPersistEpoch(): number {
  return persistEpoch;
}

export function subscribePersist(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function markDocDirty(): void {
  if (!dirty) {
    dirty = true;
    bump();
  }
  scheduleAutosave();
}

export function snapshotDocument(): CanvasDocument {
  return {
    version: SCHEMA_VERSION,
    name: docName,
    camera: { ...scene.camera },
    strokes: structuredClone(scene.strokes),
    shapes: cloneShapesInline(),
    connectors: structuredClone(scene.connectors),
  };
}

function cloneShapesInline(): Shape[] {
  return scene.shapes.map((shape) => {
    if (shape.kind === "image") {
      internDocumentImages([shape]);
      return {
        ...shape,
        bbox: [...shape.bbox] as Shape["bbox"],
        textStyle: shape.textStyle ? { ...shape.textStyle } : shape.textStyle,
      };
    }
    return structuredClone(shape);
  });
}

function cloneShapesForIdb(): { shapes: Shape[]; blobs: { id: string; src: string }[] } {
  const blobs: { id: string; src: string }[] = [];
  const shapes = scene.shapes.map((shape) => {
    if (shape.kind !== "image" || !shape.src) return structuredClone(shape);
    blobs.push({ id: shape.id, src: shape.src });
    return {
      ...shape,
      src: "",
      bbox: [...shape.bbox] as Shape["bbox"],
      textStyle: shape.textStyle ? { ...shape.textStyle } : shape.textStyle,
    };
  });
  return { shapes, blobs };
}

export function applyDocument(doc: CanvasDocument, name?: string): void {
  scene.strokes = Array.isArray(doc.strokes) ? doc.strokes : [];
  scene.shapes = Array.isArray(doc.shapes) ? doc.shapes : [];
  scene.connectors = Array.isArray(doc.connectors) ? doc.connectors : [];
  for (const connector of scene.connectors) {
    if ((connector.route as string | undefined) === "orthogonal") connector.route = "z";
  }
  for (const shape of scene.shapes) {
    if (shape.kind === "arrow" && (shape.route as string | undefined) === "orthogonal") {
      shape.route = "z";
    }
  }
  internDocumentImages(scene.shapes);
  pruneImageCache();
  if (doc.camera && Number.isFinite(doc.camera.scale)) {
    scene.camera.x = doc.camera.x;
    scene.camera.y = doc.camera.y;
    scene.camera.scale = doc.camera.scale;
    markCameraChanged();
  }
  scene.wetStroke = null;
  scene.wetPredicted = [];
  scene.draftShape = null;
  scene.draftBind = null;
  scene.selectedIds = [];
  clearPathFocus();
  markSelectionChanged();
  scene.marquee = null;
  scene.lasso = null;
  scene.rotateHint = null;
  scene.rotateFrame = null;
  scene.editingId = null;
  docName = name ?? doc.name ?? "untitled";
  dirty = false;
  resetHistory();
  markPaperDirty();
  markWetDirty();
  bump();
}

function ensureLifecycle(): void {
  if (lifecycleBound || typeof window === "undefined") return;
  lifecycleBound = true;
  const flush = (): void => {
    void persistAutosave();
  };
  window.addEventListener("pagehide", flush);
  window.addEventListener("beforeunload", flush);
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      if (!db.objectStoreNames.contains(BLOB_STORE)) db.createObjectStore(BLOB_STORE);
    };
    req.onsuccess = () => {
      idbOpenCount += 1;
      const db = req.result;
      db.onclose = () => {
        dbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error ?? new Error("IndexedDB unavailable"));
  });
}

function getDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = openDb().catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

async function hydrateImageSrcs(doc: CanvasDocument, db: IDBDatabase): Promise<void> {
  const missing = doc.shapes.filter((shape) => shape.kind === "image" && !shape.src);
  if (missing.length === 0 || !db.objectStoreNames.contains(BLOB_STORE)) return;
  for (const shape of missing) {
    if (shape.kind !== "image") continue;
    const rec = await new Promise<{ blob?: Blob; src?: string } | Blob | undefined>((resolve, reject) => {
      const tx = db.transaction(BLOB_STORE, "readonly");
      const req = tx.objectStore(BLOB_STORE).get(shape.id);
      req.onsuccess = () => resolve(req.result as { blob?: Blob; src?: string } | Blob | undefined);
      req.onerror = () => reject(req.error);
    }).catch(() => undefined);
    if (rec instanceof Blob) {
      shape.src = await dataUrlFromBlob(rec);
      rememberImageBlob(shape.id, rec);
    } else if (rec?.blob instanceof Blob) {
      shape.src = await dataUrlFromBlob(rec.blob);
      rememberImageBlob(shape.id, rec.blob);
    } else if (rec && "src" in rec && rec.src) {
      shape.src = rec.src;
    }
  }
}

async function idbGet(): Promise<CanvasDocument | null> {
  try {
    const db = await getDb();
    const doc = await new Promise<CanvasDocument | null>((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(AUTOSAVE_KEY);
      req.onsuccess = () => resolve((req.result as CanvasDocument | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
    if (doc) await hydrateImageSrcs(doc, db);
    return doc;
  } catch {
    return null;
  }
}

async function putImageBlobs(db: IDBDatabase, blobs: { id: string; src: string }[]): Promise<void> {
  if (blobs.length === 0 || !db.objectStoreNames.contains(BLOB_STORE)) return;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(BLOB_STORE, "readwrite");
    const store = tx.objectStore(BLOB_STORE);
    for (const item of blobs) {
      const existing = getImageBlob(item.id);
      if (existing) {
        store.put(existing, item.id);
        continue;
      }
      store.put({ src: item.src }, item.id);
      void blobFromDataUrl(item.src).then((blob) => {
        if (blob) rememberImageBlob(item.id, blob);
      });
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbSet(doc: CanvasDocument, blobs: { id: string; src: string }[]): Promise<void> {
  try {
    const db = await getDb();
    await putImageBlobs(db, blobs);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(doc, AUTOSAVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    /* offline draft is best-effort */
  }
}

function autosaveDelay(): number {
  const n = scene.strokes.length + scene.shapes.length + scene.connectors.length;
  let pts = 0;
  for (const stroke of scene.strokes) pts += stroke.points.length;
  if (pts > 8000 || n > 400) return 2000;
  if (pts > 2000 || n > 120) return 1000;
  return 400;
}

export function scheduleAutosave(): void {
  ensureLifecycle();
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    void persistAutosave();
  }, autosaveDelay());
}

export async function persistAutosave(): Promise<void> {
  ensureLifecycle();
  if (saving) {
    saveAgain = true;
    return;
  }
  saving = true;
  try {
    const t0 = performance.now();
    const { shapes, blobs } = cloneShapesForIdb();
    const doc: CanvasDocument = {
      version: SCHEMA_VERSION,
      name: docName,
      camera: { ...scene.camera },
      strokes: structuredClone(scene.strokes),
      shapes,
      connectors: structuredClone(scene.connectors),
    };
    await idbSet(doc, blobs);
    lastSaveMs = performance.now() - t0;
    if (dirty) {
      dirty = false;
      bump();
    }
  } finally {
    saving = false;
    if (saveAgain) {
      saveAgain = false;
      void persistAutosave();
    }
  }
}

export async function restoreAutosave(): Promise<boolean> {
  const doc = await idbGet();
  if (!doc || doc.version !== SCHEMA_VERSION) return false;
  if (
    (!doc.strokes || doc.strokes.length === 0) &&
    (!doc.shapes || doc.shapes.length === 0) &&
    (!doc.connectors || doc.connectors.length === 0)
  ) {
    return false;
  }
  applyDocument(doc);
  return true;
}

function fileStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export async function saveDocumentFile(): Promise<void> {
  const doc = snapshotDocument();
  const json = JSON.stringify(doc, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const name = `${docName || "canvas"}-${fileStamp()}.json`;
  const picker = (window as Window & { showSaveFilePicker?: (opts: unknown) => Promise<FileSystemFileHandle> })
    .showSaveFilePicker;
  if (typeof picker === "function") {
    const handle = await picker({
      suggestedName: name,
      types: [{ description: "Canvas", accept: { "application/json": [".json"] } }],
    });
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
  } else {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }
  dirty = false;
  bump();
}

export async function openDocumentFile(): Promise<void> {
  const picker = (window as Window & { showOpenFilePicker?: (opts: unknown) => Promise<FileSystemFileHandle[]> })
    .showOpenFilePicker;
  let file: File | null = null;
  if (typeof picker === "function") {
    const [handle] = await picker({
      types: [{ description: "Canvas", accept: { "application/json": [".json"] } }],
      multiple: false,
    });
    if (handle) file = await handle.getFile();
  } else {
    file = await new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "application/json";
      input.onchange = () => resolve(input.files?.[0] ?? null);
      input.click();
    });
  }
  if (!file) return;
  const parsed = JSON.parse(await file.text()) as CanvasDocument;
  if (!parsed || typeof parsed !== "object") throw new Error("Not a canvas file");
  const name = file.name.replace(/\.json$/i, "");
  applyDocument({ ...parsed, version: SCHEMA_VERSION }, name);
  await persistAutosave();
}

export function seedStarterIfNeeded(): boolean {
  const empty =
    scene.shapes.length === 0 && scene.strokes.length === 0 && scene.connectors.length === 0;
  const legacy = isLegacyStarter(scene.shapes);
  if (!empty && !legacy) return false;
  if (empty) {
    try {
      if (localStorage.getItem(STARTER_KEY) === "1") return false;
    } catch {
      return false;
    }
  }
  applyDocument(buildStarterDocument());
  adoptIntoFrames();
  try {
    localStorage.setItem(STARTER_KEY, "1");
  } catch {
    /* flag is best-effort */
  }
  void persistAutosave();
  return true;
}

export function newDocument(): void {
  applyDocument({
    version: SCHEMA_VERSION,
    name: "untitled",
    camera: { x: scene.camera.x, y: scene.camera.y, scale: 1 },
    strokes: [],
    shapes: [],
    connectors: [],
  });
  void persistAutosave();
}
