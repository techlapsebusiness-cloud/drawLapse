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
import { FutureDocumentError, migrateDocument, SCHEMA_VERSION } from "./migrate";
import { markCameraChanged, markPaperDirty, markSelectionChanged, markWetDirty, scene, subscribeCamera } from "./scene";
import { clearPathFocus } from "./pathFocus";
import type { Camera, Connector, Shape, Stroke } from "./types";

const STARTER_KEY = "ic-starter-placed";
const STARTER_KEY_LEGACY = "ic-starter-\u0073eeded";
const CRISP_BACKUP_KEY = "backup-before-crisp";
const CRISP_NOTICE_KEY = "ic-crisp-notice";

let migrationNotice: string | null = null;

export function migrationMessage(): string | null {
  return migrationNotice;
}

export function dismissMigrationMessage(): void {
  migrationNotice = null;
  try {
    localStorage.setItem(CRISP_NOTICE_KEY, "1");
  } catch {
    /* the notice can show again */
  }
  bump();
}

export { SCHEMA_VERSION };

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
const INDEX_KEY = "__index";
const CURRENT_KEY = "__current";
const DB_VERSION = 3;

export type DocMeta = {
  id: string;
  name: string;
  updatedAt: number;
  thumbnail: string | null;
};

let docName = "untitled";
let docId = "";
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
let autosaveBlock: string | null = null;
let persistError: string | null = null;
let persistWarning: string | null = null;

/**
 * Non-null when the stored document must not be overwritten — currently only when it was
 * written by a newer build. Cleared by starting a new document.
 */
export function getAutosaveBlock(): string | null {
  return autosaveBlock;
}

export function getPersistStats(): {
  lastSaveMs: number;
  saving: boolean;
  idbOpenCount: number;
  dirty: boolean;
} {
  return { lastSaveMs, saving, idbOpenCount, dirty };
}

export function getPersistError(): string | null {
  return persistError;
}

export function getPersistWarning(): string | null {
  return persistWarning;
}

export function getDocId(): string {
  return docId;
}

function newDocId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function setPersistError(message: string | null): void {
  if (persistError === message) return;
  persistError = message;
  bump();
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

function storeGet<T>(db: IDBDatabase, key: string): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

function storePut(db: IDBDatabase, key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function storeDelete(db: IDBDatabase, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function readIndex(db: IDBDatabase): Promise<DocMeta[]> {
  const index = await storeGet<DocMeta[]>(db, INDEX_KEY);
  return Array.isArray(index) ? index : [];
}

async function writeIndex(db: IDBDatabase, index: DocMeta[]): Promise<void> {
  await storePut(db, INDEX_KEY, index);
}

async function ensureLibrary(db: IDBDatabase): Promise<void> {
  const current = await storeGet<string>(db, CURRENT_KEY);
  if (current) return;
  const legacy = await storeGet<CanvasDocument>(db, AUTOSAVE_KEY);
  const id = newDocId();
  if (legacy && (legacy.shapes?.length || legacy.strokes?.length || legacy.connectors?.length)) {
    await storePut(db, id, legacy);
    await writeIndex(db, [
      { id, name: legacy.name || "untitled", updatedAt: Date.now(), thumbnail: null },
    ]);
  } else {
    await writeIndex(db, []);
  }
  await storePut(db, CURRENT_KEY, id);
}

async function idbGet(): Promise<CanvasDocument | null> {
  try {
    const db = await getDb();
    await ensureLibrary(db);
    const current = (await storeGet<string>(db, CURRENT_KEY)) ?? "";
    docId = current || docId || newDocId();
    if (!current) await storePut(db, CURRENT_KEY, docId);
    const doc =
      (await storeGet<CanvasDocument>(db, docId)) ?? (await storeGet<CanvasDocument>(db, AUTOSAVE_KEY));
    if (doc) await hydrateImageSrcs(doc, db);
    setPersistError(null);
    return doc;
  } catch {
    setPersistError("Not saving — storage unavailable");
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

async function makeThumbnail(): Promise<string | null> {
  try {
    const { rasterizeScene, exportBounds } = await import("./export");
    const bounds = exportBounds("drawing");
    const canvas = rasterizeScene(bounds, 0.18, "theme", false);
    const small = document.createElement("canvas");
    small.width = 240;
    small.height = 150;
    const ctx = small.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#1a1916";
    ctx.fillRect(0, 0, small.width, small.height);
    const scale = Math.min(small.width / canvas.width, small.height / canvas.height);
    const w = canvas.width * scale;
    const h = canvas.height * scale;
    ctx.drawImage(canvas, (small.width - w) / 2, (small.height - h) / 2, w, h);
    return small.toDataURL("image/jpeg", 0.7);
  } catch {
    return null;
  }
}

async function requestPersist(): Promise<void> {
  try {
    await navigator.storage?.persist?.();
  } catch {
    /* permission is best-effort */
  }
}

async function idbSet(doc: CanvasDocument, blobs: { id: string; src: string }[]): Promise<void> {
  try {
    const db = await getDb();
    await ensureLibrary(db);
    if (!docId) {
      docId = (await storeGet<string>(db, CURRENT_KEY)) || newDocId();
      await storePut(db, CURRENT_KEY, docId);
    }
    await putImageBlobs(db, blobs);
    await storePut(db, docId, doc);
    await storePut(db, AUTOSAVE_KEY, doc);
    const thumb = await makeThumbnail();
    const index = await readIndex(db);
    const next: DocMeta = {
      id: docId,
      name: doc.name || "untitled",
      updatedAt: Date.now(),
      thumbnail: thumb,
    };
    const i = index.findIndex((item) => item.id === docId);
    if (i >= 0) index[i] = next;
    else index.unshift(next);
    await writeIndex(db, index);
    setPersistError(null);
    persistWarning = null;
    void requestPersist();
  } catch (err) {
    const quota = err instanceof DOMException && err.name === "QuotaExceededError";
    setPersistError(quota ? "Storage full — export a JSON copy" : "Not saving — storage unavailable");
    if (quota) persistWarning = "quota";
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
  if (typeof window === "undefined") return;
  ensureLifecycle();
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    void persistAutosave();
  }, autosaveDelay());
}

export async function persistAutosave(): Promise<void> {
  ensureLifecycle();
  if (autosaveBlock) return;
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

async function rememberCrispBackup(raw: { version?: number }): Promise<void> {
  try {
    if (localStorage.getItem(CRISP_NOTICE_KEY) === "1") return;
  } catch {
    return;
  }
  try {
    const db = await getDb();
    const existing = await storeGet(db, CRISP_BACKUP_KEY);
    if (!existing) await storePut(db, CRISP_BACKUP_KEY, raw);
    migrationNotice =
      "This diagram was redrawn with exact geometry. A copy of the previous file is saved on this device.";
  } catch {
    migrationNotice = "This diagram was redrawn with exact geometry.";
  }
}

export async function restoreAutosave(): Promise<boolean> {
  const stored = await idbGet();
  if (!stored) return false;
  let doc: CanvasDocument;
  try {
    await rememberCrispBackup(stored);
    doc = migrateDocument(stored);
  } catch (err) {
    if (err instanceof FutureDocumentError) {
      // A newer build wrote this. Keep it readable for that build instead of letting the
      // starter scene autosave over it.
      autosaveBlock = err.message;
      bump();
    }
    return false;
  }
  if (doc.strokes.length === 0 && doc.shapes.length === 0 && doc.connectors.length === 0) {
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
  const raw = JSON.parse(await file.text()) as { version?: number };
  await rememberCrispBackup(raw);
  const doc = migrateDocument(raw);
  const name = file.name.replace(/\.json$/i, "");
  // Opening a file is a deliberate replacement, so it also clears a future-document block.
  autosaveBlock = null;
  applyDocument(doc, name);
  await persistAutosave();
}

export function placeStarterIfNeeded(): boolean {
  const empty =
    scene.shapes.length === 0 && scene.strokes.length === 0 && scene.connectors.length === 0;
  const legacy = isLegacyStarter(scene.shapes);
  if (!empty && !legacy) return false;
  if (empty) {
    try {
      if (localStorage.getItem(STARTER_KEY) === "1" || localStorage.getItem(STARTER_KEY_LEGACY) === "1") return false;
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
  autosaveBlock = null;
  docId = newDocId();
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

export async function listDocuments(): Promise<DocMeta[]> {
  try {
    const db = await getDb();
    await ensureLibrary(db);
    return readIndex(db);
  } catch {
    return [];
  }
}

export async function openLibraryDocument(id: string): Promise<boolean> {
  try {
    await persistAutosave();
    const db = await getDb();
    const doc = await storeGet<CanvasDocument>(db, id);
    if (!doc) return false;
    await hydrateImageSrcs(doc, db);
    docId = id;
    await storePut(db, CURRENT_KEY, id);
    autosaveBlock = null;
    applyDocument(migrateDocument(doc), doc.name);
    return true;
  } catch (err) {
    if (err instanceof FutureDocumentError) {
      autosaveBlock = err.message;
      bump();
    }
    return false;
  }
}

export async function duplicateLibraryDocument(id: string): Promise<string | null> {
  try {
    const db = await getDb();
    const doc = await storeGet<CanvasDocument>(db, id);
    if (!doc) return null;
    const copyId = newDocId();
    const copy = { ...doc, name: `${doc.name || "untitled"} copy` };
    await storePut(db, copyId, copy);
    const index = await readIndex(db);
    const src = index.find((item) => item.id === id);
    index.unshift({
      id: copyId,
      name: copy.name,
      updatedAt: Date.now(),
      thumbnail: src?.thumbnail ?? null,
    });
    await writeIndex(db, index);
    bump();
    return copyId;
  } catch {
    return null;
  }
}

export async function deleteLibraryDocument(id: string): Promise<void> {
  const db = await getDb();
  await storeDelete(db, id);
  const index = (await readIndex(db)).filter((item) => item.id !== id);
  await writeIndex(db, index);
  if (docId === id) newDocument();
  bump();
}

export async function renameLibraryDocument(id: string, name: string): Promise<void> {
  const db = await getDb();
  const index = await readIndex(db);
  const item = index.find((entry) => entry.id === id);
  if (item) item.name = name;
  await writeIndex(db, index);
  if (id === docId) {
    docName = name;
    bump();
  }
}

export async function dropImageBlobs(): Promise<void> {
  try {
    const db = await getDb();
    if (!db.objectStoreNames.contains(BLOB_STORE)) return;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(BLOB_STORE, "readwrite");
      tx.objectStore(BLOB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    persistWarning = null;
    setPersistError(null);
  } catch {
    setPersistError("Could not free image storage");
  }
}

subscribeCamera(() => {
  markDocDirty();
});
