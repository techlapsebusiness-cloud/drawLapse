import { deserializeScene, emptyScene, serializeScene, type Scene } from "./scene";

/** A new database, so documents saved by the previous canvas stay untouched. */
const DB_NAME = "drawlapse-canvas";
const DB_VERSION = 2;
const SCENES = "scenes";
const THUMBS = "thumbs";
const META = "meta";
/** The single document from before the gallery. Migrated on first open. */
const LEGACY_KEY = "current";
const ACTIVE = "active";

export type CanvasSummary = { id: string; name: string; createdAt: number; updatedAt: number };

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SCENES)) db.createObjectStore(SCENES);
      if (!db.objectStoreNames.contains(THUMBS)) db.createObjectStore(THUMBS);
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(stores: string | string[], mode: IDBTransactionMode, op: (trx: IDBTransaction) => Promise<T> | T): Promise<T> {
  const names = typeof stores === "string" ? [stores] : stores;
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const trx = db.transaction(names, mode);
        let result: T;
        Promise.resolve(op(trx))
          .then((value) => {
            result = value;
          })
          .catch((err: unknown) => {
            trx.abort();
            reject(err);
          });
        trx.oncomplete = () => {
          db.close();
          resolve(result);
        };
        trx.onerror = () => {
          db.close();
          reject(trx.error);
        };
        trx.onabort = () => {
          db.close();
          reject(trx.error ?? new Error("transaction aborted"));
        };
      }),
  );
}

function run(stores: string | string[], mode: IDBTransactionMode, fn: (trx: IDBTransaction) => void): Promise<void> {
  const names = typeof stores === "string" ? [stores] : stores;
  return openDb().then(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const trx = db.transaction(names, mode);
        trx.oncomplete = () => {
          db.close();
          resolve();
        };
        trx.onerror = () => {
          db.close();
          reject(trx.error);
        };
        try {
          fn(trx);
        } catch (err) {
          db.close();
          reject(err);
        }
      }),
  );
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let openId: string | null = null;
const openListeners = new Set<() => void>();

export function setOpenCanvas(id: string): void {
  openId = id;
  for (const listener of openListeners) listener();
}

export function openCanvasId(): string | null {
  return openId;
}

export function subscribeOpenCanvas(listener: () => void): () => void {
  openListeners.add(listener);
  return () => openListeners.delete(listener);
}

export function newCanvasId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function listCanvases(): Promise<CanvasSummary[]> {
  await migrateLegacy();
  const rows = await tx(SCENES, "readonly", (trx) => {
    const store = trx.objectStore(SCENES);
    const keysP = request(store.getAllKeys());
    const valsP = request(store.getAll() as IDBRequest<unknown[]>);
    return Promise.all([keysP, valsP]).then(([keys, vals]) => {
      const out: CanvasSummary[] = [];
      keys.forEach((key, i) => {
        if (typeof key !== "string" || key === LEGACY_KEY || typeof vals[i] !== "string") return;
        const scene = deserializeScene(vals[i]);
        out.push({ id: key, name: scene.name, createdAt: scene.createdAt, updatedAt: scene.updatedAt });
      });
      return out;
    });
  });
  rows.sort((a, b) => b.updatedAt - a.updatedAt);
  return rows;
}

export async function loadCanvas(id: string): Promise<Scene | null> {
  const json = await tx(SCENES, "readonly", (trx) => request(trx.objectStore(SCENES).get(id) as IDBRequest<string | undefined>));
  return json === undefined ? null : deserializeScene(json);
}

export async function saveCanvas(id: string, scene: Scene): Promise<void> {
  await tx(SCENES, "readwrite", (trx) => request(trx.objectStore(SCENES).put(serializeScene(scene), id)));
}

export function deleteCanvas(id: string): Promise<void> {
  return run([SCENES, THUMBS, META], "readwrite", (trx) => {
    const meta = trx.objectStore(META);
    const active = meta.get(ACTIVE);
    trx.objectStore(SCENES).delete(id);
    trx.objectStore(THUMBS).delete(id);
    active.onsuccess = () => {
      if (active.result === id) meta.delete(ACTIVE);
    };
  });
}

export async function duplicateCanvas(id: string, now = Date.now()): Promise<string> {
  const scene = await loadCanvas(id);
  if (!scene) throw new Error("Canvas not found");
  const copyId = newCanvasId();
  const copy: Scene = {
    ...scene,
    name: commitCopyName(scene.name),
    createdAt: now,
    updatedAt: now,
    items: scene.items.map((item) => ({ ...item, id: newCanvasId() })),
  };
  await saveCanvas(copyId, copy);
  const thumb = await loadThumb(id);
  if (thumb) await saveThumb(copyId, thumb);
  return copyId;
}

function commitCopyName(name: string): string {
  const next = `Copy of ${name}`.trim().slice(0, 80);
  return next.length > 0 ? next : name;
}

export async function activeCanvasId(): Promise<string | null> {
  const id = await tx(META, "readonly", (trx) => request(trx.objectStore(META).get(ACTIVE) as IDBRequest<string | undefined>));
  return typeof id === "string" ? id : null;
}

export async function setActiveCanvas(id: string): Promise<void> {
  await tx(META, "readwrite", (trx) => request(trx.objectStore(META).put(id, ACTIVE)));
}

export function migrateLegacy(): Promise<void> {
  return run([SCENES, META], "readwrite", (trx) => {
    const scenes = trx.objectStore(SCENES);
    const meta = trx.objectStore(META);
    const legacy = scenes.get(LEGACY_KEY);
    const active = meta.get(ACTIVE);
    let json: string | undefined;
    let activeId: string | undefined;
    let pending = 2;
    const finish = (): void => {
      if (--pending !== 0 || typeof json !== "string") return;
      const scene = deserializeScene(json);
      const id = newCanvasId();
      scenes.put(serializeScene(scene), id);
      scenes.delete(LEGACY_KEY);
      if (typeof activeId !== "string") meta.put(id, ACTIVE);
    };
    legacy.onsuccess = () => {
      json = typeof legacy.result === "string" ? legacy.result : undefined;
      finish();
    };
    active.onsuccess = () => {
      activeId = typeof active.result === "string" ? active.result : undefined;
      finish();
    };
  });
}

/** The canvas the editor should open: the URL id, the last active one, or a new dated canvas. */
export async function ensureCanvas(preferred: string | null, now = Date.now()): Promise<{ id: string; scene: Scene }> {
  await migrateLegacy();
  if (preferred) {
    const scene = await loadCanvas(preferred);
    if (scene) {
      await setActiveCanvas(preferred);
      return { id: preferred, scene };
    }
  }
  const active = await activeCanvasId();
  if (active) {
    const scene = await loadCanvas(active);
    if (scene) return { id: active, scene };
  }
  const rows = await listCanvases();
  const first = rows[0];
  if (first) {
    const scene = await loadCanvas(first.id);
    if (scene) {
      await setActiveCanvas(first.id);
      return { id: first.id, scene };
    }
  }
  const id = newCanvasId();
  const scene = emptyScene(now);
  await saveCanvas(id, scene);
  await setActiveCanvas(id);
  return { id, scene };
}

export async function createCanvas(scene: Scene): Promise<string> {
  const id = newCanvasId();
  await saveCanvas(id, scene);
  await setActiveCanvas(id);
  return id;
}

export async function saveThumb(id: string, blob: Blob): Promise<void> {
  await tx(THUMBS, "readwrite", (trx) => request(trx.objectStore(THUMBS).put(blob, id)));
}

export async function loadThumb(id: string): Promise<Blob | null> {
  const blob = await tx(THUMBS, "readonly", (trx) => request(trx.objectStore(THUMBS).get(id) as IDBRequest<Blob | undefined>));
  return blob instanceof Blob ? blob : null;
}
