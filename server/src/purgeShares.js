import admin from "firebase-admin";
import { initFirebaseAdmin } from "./firebase.js";

/** Deletes expired and revoked share documents and their ciphertext. */
export async function purgeShares(now = new Date()) {
  initFirebaseAdmin();
  const db = admin.firestore();
  const bucket = admin.storage().bucket();
  const expired = await db.collection("shares").where("expiresAt", "<=", admin.firestore.Timestamp.fromDate(now)).get();
  const revoked = await db.collection("shares").where("revoked", "==", true).get();
  const docs = new Map();
  for (const doc of [...expired.docs, ...revoked.docs]) docs.set(doc.id, doc);
  let removed = 0;
  for (const [id, doc] of docs) {
    await bucket.file(`shares/${id}`).delete({ ignoreNotFound: true });
    await doc.ref.delete();
    removed += 1;
  }
  return removed;
}
