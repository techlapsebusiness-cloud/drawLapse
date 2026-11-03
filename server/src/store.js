import { query, queryOne } from "./db.js";
import { licenseFromSubscription, mysqlDate } from "./lib.js";

export async function upsertUser({ uid, email, name }) {
  const existing = await queryOne("SELECT * FROM users WHERE firebase_uid = ? LIMIT 1", [uid]);
  if (existing) {
    if (existing.deleted_at) {
      await query(
        "UPDATE users SET email = ?, name = ?, deleted_at = NULL, last_login_at = UTC_TIMESTAMP(3) WHERE id = ?",
        [email, name || "", existing.id],
      );
    } else {
      await query(
        "UPDATE users SET email = ?, name = ?, last_login_at = UTC_TIMESTAMP(3) WHERE id = ?",
        [email, name || existing.name, existing.id],
      );
    }
    return queryOne("SELECT * FROM users WHERE id = ?", [existing.id]);
  }
  const result = await query(
    "INSERT INTO users (firebase_uid, email, name) VALUES (?, ?, ?)",
    [uid, email, name || ""],
  );
  await query("INSERT INTO subscriptions (user_id, status, source) VALUES (?, 'free', 'razorpay')", [
    result.insertId,
  ]);
  return queryOne("SELECT * FROM users WHERE id = ?", [result.insertId]);
}

export async function userById(id) {
  return queryOne("SELECT * FROM users WHERE id = ? LIMIT 1", [id]);
}

export async function userByUid(uid) {
  return queryOne("SELECT * FROM users WHERE firebase_uid = ? AND deleted_at IS NULL LIMIT 1", [uid]);
}

export async function userByRazorpayCustomer(customerId) {
  return queryOne(
    `SELECT u.* FROM users u
     JOIN subscriptions s ON s.user_id = u.id
     WHERE s.razorpay_customer_id = ? LIMIT 1`,
    [customerId],
  );
}

export async function userByRazorpaySubscription(subscriptionId) {
  return queryOne(
    `SELECT u.* FROM users u
     JOIN subscriptions s ON s.user_id = u.id
     WHERE s.razorpay_subscription_id = ? LIMIT 1`,
    [subscriptionId],
  );
}

export async function getSubscription(userId) {
  return queryOne("SELECT * FROM subscriptions WHERE user_id = ? LIMIT 1", [userId]);
}

export async function saveSubscription(userId, patch) {
  const current = await getSubscription(userId);
  if (!current) {
    await query(
      `INSERT INTO subscriptions
        (user_id, razorpay_customer_id, razorpay_subscription_id, plan_id, status, current_period_end, cancel_at_period_end, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        patch.razorpay_customer_id ?? null,
        patch.razorpay_subscription_id ?? null,
        patch.plan_id ?? null,
        patch.status ?? "free",
        mysqlDate(patch.current_period_end),
        patch.cancel_at_period_end ? 1 : 0,
        patch.source ?? "razorpay",
      ],
    );
    return getSubscription(userId);
  }
  const sets = [];
  const params = [];
  const set = (col, value) => {
    sets.push(`${col} = ?`);
    params.push(value);
  };
  if ("razorpay_customer_id" in patch) set("razorpay_customer_id", patch.razorpay_customer_id ?? null);
  if ("razorpay_subscription_id" in patch) set("razorpay_subscription_id", patch.razorpay_subscription_id ?? null);
  if ("plan_id" in patch) set("plan_id", patch.plan_id ?? null);
  if ("status" in patch) set("status", patch.status);
  if ("current_period_end" in patch) set("current_period_end", mysqlDate(patch.current_period_end));
  if ("cancel_at_period_end" in patch) set("cancel_at_period_end", patch.cancel_at_period_end ? 1 : 0);
  if ("source" in patch) set("source", patch.source);
  if (sets.length === 0) return current;
  params.push(userId);
  await query(`UPDATE subscriptions SET ${sets.join(", ")} WHERE user_id = ?`, params);
  return getSubscription(userId);
}

export async function sessionPayload(user) {
  const sub = await getSubscription(user.id);
  return {
    user: {
      id: String(user.id),
      email: user.email,
      name: user.name,
    },
    license: licenseFromSubscription(sub),
  };
}

export async function recordPayment({
  userId,
  paymentId,
  orderId,
  amount,
  currency,
  status,
  eventId,
}) {
  try {
    await query(
      `INSERT INTO payments
        (user_id, razorpay_payment_id, razorpay_order_id, amount, currency, status, raw_event_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [userId, paymentId || null, orderId || null, amount || 0, currency || "INR", status, eventId || null],
    );
  } catch (err) {
    if (err?.code === "ER_DUP_ENTRY") return;
    throw err;
  }
}

export async function anonymizeUser(userId) {
  await query(
    `UPDATE users SET
      email = CONCAT('deleted+', id, '@invalid.local'),
      name = '',
      firebase_uid = CONCAT('deleted:', id, ':', UNIX_TIMESTAMP()),
      deleted_at = UTC_TIMESTAMP(3)
     WHERE id = ?`,
    [userId],
  );
  await query(
    `UPDATE subscriptions SET
      status = 'cancelled',
      cancel_at_period_end = 0,
      razorpay_customer_id = NULL,
      razorpay_subscription_id = NULL
     WHERE user_id = ?`,
    [userId],
  );
}

export async function audit(adminId, action, targetUserId, meta) {
  await query(
    "INSERT INTO admin_audit_log (admin_id, action, target_user_id, meta_json) VALUES (?, ?, ?, ?)",
    [adminId, action, targetUserId ?? null, meta ? JSON.stringify(meta) : null],
  );
}
