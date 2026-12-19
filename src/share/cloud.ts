import { collection, doc, getDoc, getDocs, getFirestore, query, setDoc, Timestamp, updateDoc, where } from "firebase/firestore";
import { getBytes, getStorage, ref, uploadBytes } from "firebase/storage";
import { initFirebase } from "../firebase";
import { bytesToBase64url, sealScene, shareUrl } from "./seal";

export const SHARE_EXPIRIES = ["24h", "7d", "30d", "never"] as const;
export type ShareExpiry = (typeof SHARE_EXPIRIES)[number];

const EXPIRY_MS: Record<ShareExpiry, number | null> = {
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
  never: null,
};

export type ShareRecord = {
  id: string;
  ownerUid: string;
  canvasId: string;
  name: string;
  createdAt: number;
  expiresAt: number | null;
  revoked: boolean;
};

function db() {
  return getFirestore(initFirebase());
}

function bucket() {
  return getStorage(initFirebase());
}

function shareId(): string {
  return bytesToBase64url(crypto.getRandomValues(new Uint8Array(16)));
}

export function expiryFromChoice(choice: ShareExpiry, now = Date.now()): number | null {
  const ms = EXPIRY_MS[choice];
  return ms === null ? null : now + ms;
}

/** Uploads ciphertext only. The returned URL carries the key in the fragment. */
export async function publishShare(opts: {
  ownerUid: string;
  canvasId: string;
  name: string;
  json: string;
  expiry: ShareExpiry;
}): Promise<string> {
  const sealed = await sealScene(opts.json);
  const id = shareId();
  const createdAt = Date.now();
  const expiresAt = expiryFromChoice(opts.expiry, createdAt);
  await uploadBytes(ref(bucket(), `shares/${id}`), sealed.body, { contentType: "application/octet-stream" });
  await setDoc(doc(db(), "shares", id), {
    id,
    ownerUid: opts.ownerUid,
    canvasId: opts.canvasId,
    name: opts.name,
    createdAt,
    expiresAt: expiresAt === null ? null : Timestamp.fromMillis(expiresAt),
    revoked: false,
    views: 0,
  });
  return shareUrl(location.origin, id, sealed.key);
}

export async function listShares(ownerUid: string): Promise<ShareRecord[]> {
  const snap = await getDocs(query(collection(db(), "shares"), where("ownerUid", "==", ownerUid)));
  const rows = snap.docs.map(readRecord).filter((row): row is ShareRecord => row !== null && !row.revoked);
  rows.sort((a, b) => b.createdAt - a.createdAt);
  return rows;
}

export async function revokeShare(id: string): Promise<void> {
  await updateDoc(doc(db(), "shares", id), { revoked: true });
}

export async function revokeSharesForCanvas(ownerUid: string, canvasId: string): Promise<void> {
  const rows = await listShares(ownerUid);
  await Promise.all(rows.filter((row) => row.canvasId === canvasId).map((row) => revokeShare(row.id)));
}

export async function revokeAllShares(ownerUid: string): Promise<void> {
  const rows = await listShares(ownerUid);
  await Promise.all(rows.map((row) => revokeShare(row.id)));
}

export async function renameSharesForCanvas(ownerUid: string, canvasId: string, name: string): Promise<void> {
  const rows = await listShares(ownerUid);
  await Promise.all(rows.filter((row) => row.canvasId === canvasId).map((row) => updateDoc(doc(db(), "shares", row.id), { name })));
}

export type SharedBlob =
  | { status: "ok"; name: string; bytes: Uint8Array }
  | { status: "missing" | "off" | "expired" };

export async function fetchSharedBlob(id: string, now = Date.now()): Promise<SharedBlob> {
  const snap = await getDoc(doc(db(), "shares", id));
  if (!snap.exists()) return { status: "missing" };
  const row = readRecord(snap);
  if (!row) return { status: "missing" };
  if (row.revoked) return { status: "off" };
  if (row.expiresAt !== null && row.expiresAt <= now) return { status: "expired" };
  const bytes = new Uint8Array(await getBytes(ref(bucket(), `shares/${id}`)));
  void updateDoc(doc(db(), "shares", id), { views: (snap.data().views ?? 0) + 1 }).catch(() => undefined);
  return { status: "ok", name: row.name, bytes };
}

function readRecord(snap: { id: string; data: () => Record<string, unknown> }): ShareRecord | null {
  const data = snap.data();
  if (typeof data.ownerUid !== "string" || typeof data.name !== "string") return null;
  const expires = data.expiresAt as { toMillis?: () => number } | null;
  return {
    id: snap.id,
    ownerUid: data.ownerUid,
    canvasId: typeof data.canvasId === "string" ? data.canvasId : "",
    name: data.name,
    createdAt: typeof data.createdAt === "number" ? data.createdAt : 0,
    expiresAt: expires && typeof expires.toMillis === "function" ? expires.toMillis() : null,
    revoked: data.revoked === true,
  };
}
