import { deserializeScene, serializeScene, type Scene } from "./scene";

/** A new database, so documents saved by the previous canvas stay untouched. */
const DB_NAME = "drawlapse-canvas";
const STORE = "scenes";
const KEY = "current";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function run<T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = op(tx.objectStore(STORE));
        tx.oncomplete = () => {
          db.close();
          resolve(req.result);
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      }),
  );
}

/** Raw bytes as stored, for the byte-identical reload check. */
export function loadSceneJson(): Promise<string | undefined> {
  return run("readonly", (store) => store.get(KEY) as IDBRequest<string | undefined>);
}

/** Throws SceneVersionError for a scene written by another version; the stored bytes are left alone. */
export async function loadScene(): Promise<Scene | null> {
  const json = await loadSceneJson();
  return json === undefined ? null : deserializeScene(json);
}

export async function saveScene(scene: Scene): Promise<void> {
  await run("readwrite", (store) => store.put(serializeScene(scene), KEY));
}
