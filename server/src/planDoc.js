import admin from "firebase-admin";
import { initFirebaseAdmin } from "./firebase.js";
import { licenseFromSubscription } from "./lib.js";
import { getSubscription } from "./store.js";

function statusOf(sub, license) {
  if (!sub) return "active";
  if (sub.status === "past_due") return "past_due";
  if (sub.status === "cancelled" || sub.cancel_at_period_end) return "cancelled";
  if (license.tier === "pro") return "active";
  return sub.status === "free" ? "active" : "active";
}

/** Writes the read-only user doc. The client never writes plan or status. */
export async function writeUserPlan(uid, userId) {
  if (!uid) return;
  initFirebaseAdmin();
  const sub = userId ? await getSubscription(userId) : null;
  const license = licenseFromSubscription(sub);
  const periodEnd = license.periodEnd ? admin.firestore.Timestamp.fromMillis(license.periodEnd) : null;
  await admin.firestore().doc(`users/${uid}`).set(
    {
      plan: license.tier === "pro" ? "pro" : "free",
      status: statusOf(sub, license),
      currentPeriodEnd: periodEnd,
      razorpaySubscriptionId: sub?.razorpay_subscription_id || null,
    },
    { merge: true },
  );
}

export async function writeUserPayment(uid, payment) {
  if (!uid || !payment?.id) return;
  initFirebaseAdmin();
  await admin
    .firestore()
    .doc(`users/${uid}/payments/${payment.id}`)
    .set(
      {
        amount: payment.amount || 0,
        currency: payment.currency || "INR",
        status: payment.status || "captured",
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
}

export async function deleteUserPlan(uid) {
  if (!uid) return;
  initFirebaseAdmin();
  const db = admin.firestore();
  const payments = await db.collection(`users/${uid}/payments`).listDocuments();
  await Promise.all(payments.map((ref) => ref.delete()));
  await db.doc(`users/${uid}`).delete();
}

export async function revokeOwnerShares(uid) {
  if (!uid) return;
  initFirebaseAdmin();
  const snap = await admin.firestore().collection("shares").where("ownerUid", "==", uid).get();
  await Promise.all(snap.docs.map((doc) => doc.ref.update({ revoked: true })));
}
