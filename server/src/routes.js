import { createHmac } from "node:crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import { config } from "./config.js";
import { query, queryOne } from "./db.js";
import { verifyIdToken } from "./firebase.js";
import { deleteUserPlan, revokeOwnerShares, writeUserPayment, writeUserPlan } from "./planDoc.js";
import {
  licenseFromSubscription,
  mysqlDate,
  pageOffset,
  parseCheckoutAmount,
  readCookie,
  serializeCookie,
  verifyCheckoutSignature,
  verifyRazorpaySignature,
} from "./lib.js";
import {
  cancelSubscription,
  createOrder,
  createSubscription,
  ensureCustomer,
  fetchOrder,
  refundPayment,
} from "./razorpay.js";
import {
  anonymizeUser,
  audit,
  getSubscription,
  recordPayment,
  saveSubscription,
  sessionPayload,
  upsertUser,
  userById,
  userByRazorpayCustomer,
  userByRazorpaySubscription,
  userByUid,
} from "./store.js";

const COOKIE = "admin_session";
const COOKIE_MAX = 12 * 3600;

function sendError(res, err) {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: err.message || "Server error" });
}

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

function checkoutFailure(err) {
  const statusCode = Number(err?.statusCode || 0);
  const unconfigured = err?.status === 503 && /not configured/i.test(err?.message || "");
  if (statusCode === 401 || unconfigured) {
    const wrapped = new Error("Razorpay authentication failed");
    wrapped.status = 401;
    return wrapped;
  }
  if (statusCode) {
    const wrapped = new Error("Razorpay request failed");
    wrapped.status = 500;
    return wrapped;
  }
  const wrapped = new Error(err?.message || "Server error");
  wrapped.status = err?.status || 500;
  return wrapped;
}

function checkoutReceipt(value) {
  const receipt = String(value || "").trim();
  if (/^[A-Za-z0-9_-]{1,40}$/.test(receipt)) return receipt;
  return `dl_${Date.now()}`;
}

function checkoutCurrency(value) {
  const currency = String(value || "INR").trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) throw badRequest("Currency must be a 3-letter code");
  return currency;
}

async function requireUser(req, res, next) {
  try {
    const user = await accountFromRequest(req);
    if (!user) {
      res.status(401).json({ error: "Unknown user" });
      return;
    }
    req.account = user;
    next();
  } catch (err) {
    sendError(res, err);
  }
}

async function accountFromRequest(req) {
  const decoded = await verifyIdToken(req.headers.authorization);
  return userByUid(decoded.uid);
}

function adminCookie(res, token, maxAge) {
  res.append(
    "Set-Cookie",
    serializeCookie(COOKIE, token, {
      httpOnly: true,
      secure: config.adminCookieSecure,
      sameSite: "Lax",
      maxAge,
      path: "/",
    }),
  );
}

async function requireAdmin(req, res, next) {
  try {
    const token = readCookie(req.headers.cookie, COOKIE);
    if (!token || !config.adminJwtSecret) {
      res.status(401).json({ error: "Admin sign-in required" });
      return;
    }
    const payload = jwt.verify(token, config.adminJwtSecret);
    const admin = await queryOne("SELECT id, email FROM admin_users WHERE id = ?", [payload.sub]);
    if (!admin) {
      res.status(401).json({ error: "Admin sign-in required" });
      return;
    }
    req.admin = admin;
    next();
  } catch {
    res.status(401).json({ error: "Admin sign-in required" });
  }
}

function periodFromSubscription(entity) {
  const end =
    entity?.current_end ||
    entity?.charge_at ||
    entity?.end_at ||
    (entity?.current_start ? entity.current_start + 30 * 24 * 3600 : null);
  return end ? new Date(Number(end) * 1000) : null;
}

async function applyRazorpaySubscription(entity, extra = {}) {
  if (!entity?.id) return;
  let user = await userByRazorpaySubscription(entity.id);
  if (!user && entity.customer_id) user = await userByRazorpayCustomer(entity.customer_id);
  if (!user) return;
  const statusMap = {
    created: "free",
    authenticated: "active",
    active: "active",
    pending: "past_due",
    halted: "past_due",
    cancelled: "cancelled",
    completed: "cancelled",
    expired: "cancelled",
  };
  await saveSubscription(user.id, {
    razorpay_customer_id: entity.customer_id,
    razorpay_subscription_id: entity.id,
    plan_id: entity.plan_id,
    status: statusMap[entity.status] || extra.status || "active",
    current_period_end: periodFromSubscription(entity) || extra.periodEnd,
    cancel_at_period_end: entity.status === "cancelled" ? 1 : extra.cancel_at_period_end,
    source: "razorpay",
  });
  await writeUserPlan(user.firebase_uid, user.id);
  return user;
}

export function mountRoutes(app) {
  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/v1/session", async (req, res) => {
    try {
      const decoded = await verifyIdToken(req.headers.authorization);
      const user = await upsertUser({
        uid: decoded.uid,
        email: decoded.email || "",
        name: decoded.name || "",
      });
      await writeUserPlan(decoded.uid, user.id);
      res.json(await sessionPayload(user));
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get("/v1/me", requireUser, async (req, res) => {
    try {
      await writeUserPlan(req.account.firebase_uid, req.account.id);
      res.json(await sessionPayload(req.account));
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post("/api/create-order", async (req, res) => {
    try {
      const amount = parseCheckoutAmount(req.body?.amount);
      if (amount == null) throw badRequest("Amount must be at least 100 paise");
      const currency = checkoutCurrency(req.body?.currency);
      const user = await accountFromRequest(req);
      if (!user) {
        res.status(401).json({ error: "Unknown user" });
        return;
      }
      const receipt = checkoutReceipt(req.body?.receipt);
      const order = await createOrder({
        amount,
        currency,
        receipt,
        notes: {
          user_id: String(user.id),
          product: "drawlapse-pro",
        },
      });
      res.json({
        order_id: order.id,
        amount: Number(order.amount),
        currency: order.currency,
      });
    } catch (err) {
      sendError(res, err.status === 400 ? err : checkoutFailure(err));
    }
  });

  app.post("/api/verify-payment", async (req, res) => {
    const orderId = String(req.body?.razorpay_order_id || "").trim();
    const paymentId = String(req.body?.razorpay_payment_id || "").trim();
    const signature = String(req.body?.razorpay_signature || "").trim();
    if (!orderId || !paymentId || !signature) {
      res.status(400).json({ error: "Missing payment fields" });
      return;
    }
    if (!config.razorpayKeySecret) {
      res.status(401).json({ error: "Razorpay authentication failed" });
      return;
    }
    if (!verifyCheckoutSignature(orderId, paymentId, signature, config.razorpayKeySecret)) {
      res.status(400).json({ error: "Invalid payment signature" });
      return;
    }

    let user;
    try {
      user = await accountFromRequest(req);
    } catch (err) {
      sendError(res, err.status ? err : checkoutFailure(err));
      return;
    }
    if (!user) {
      res.status(401).json({ error: "Unknown user" });
      return;
    }

    try {
      const order = await fetchOrder(orderId);
      const amount = Number(order.amount);
      const currency = String(order.currency || "INR");
      const existing = await queryOne(
        "SELECT id FROM payments WHERE razorpay_payment_id = ? LIMIT 1",
        [paymentId],
      );
      if (existing) {
        const current = await getSubscription(user.id);
        res.json({ ok: true, license: licenseFromSubscription(current) });
        return;
      }

      const periodDays = amount >= config.proAnnualPaise ? 365 : amount >= config.proPaise ? 30 : 0;
      let sub = await getSubscription(user.id);
      if (periodDays > 0) {
        const existingEnd = sub?.current_period_end ? new Date(sub.current_period_end).getTime() : 0;
        const start = Math.max(Date.now(), Number.isFinite(existingEnd) ? existingEnd : 0);
        sub = await saveSubscription(user.id, {
          status: "active",
          current_period_end: new Date(start + periodDays * 24 * 3600 * 1000),
          cancel_at_period_end: 0,
          source: "razorpay",
        });
      }
      await recordPayment({
        userId: user.id,
        paymentId,
        orderId,
        amount: Number.isFinite(amount) ? amount : 0,
        currency,
        status: "captured",
        eventId: `checkout:${paymentId}`,
      });
      res.json({ ok: true, license: licenseFromSubscription(sub) });
    } catch (err) {
      const statusCode = Number(err?.statusCode || 0);
      if (statusCode) {
        sendError(res, checkoutFailure(err));
        return;
      }
      console.error(err);
      const wrapped = new Error("Payment verified, but Pro could not be saved.");
      wrapped.status = 500;
      sendError(res, wrapped);
    }
  });

  app.post("/v1/billing/subscribe", requireUser, async (req, res) => {
    try {
      const sub = await getSubscription(req.account.id);
      const license = licenseFromSubscription(sub);
      if (license.tier === "pro" && sub?.source === "razorpay" && sub.razorpay_subscription_id) {
        res.json({ keyId: config.razorpayKeyId, subscriptionId: sub.razorpay_subscription_id });
        return;
      }
      const customerId = await ensureCustomer(
        req.account.email,
        req.account.name,
        sub?.razorpay_customer_id,
      );
      const created = await createSubscription(customerId);
      await saveSubscription(req.account.id, {
        razorpay_customer_id: customerId,
        razorpay_subscription_id: created.id,
        plan_id: created.plan_id || config.razorpayPlanId,
        status: "free",
        source: "razorpay",
        cancel_at_period_end: 0,
      });
      res.json({ keyId: config.razorpayKeyId, subscriptionId: created.id });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post("/v1/billing/cancel", requireUser, async (req, res) => {
    try {
      const sub = await getSubscription(req.account.id);
      if (!sub) {
        res.status(400).json({ error: "No subscription" });
        return;
      }
      if (sub.source === "razorpay" && sub.razorpay_subscription_id) {
        await cancelSubscription(sub.razorpay_subscription_id, true);
      }
      const next = await saveSubscription(req.account.id, {
        status: sub.status === "active" ? "cancelled" : sub.status,
        cancel_at_period_end: 1,
      });
      await writeUserPlan(req.account.firebase_uid, req.account.id);
      res.json({ license: licenseFromSubscription(next) });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.delete("/v1/account", requireUser, async (req, res) => {
    try {
      const sub = await getSubscription(req.account.id);
      if (sub?.source === "razorpay" && sub.razorpay_subscription_id) {
        try {
          await cancelSubscription(sub.razorpay_subscription_id, false);
        } catch {
          /* still anonymize */
        }
      }
      await revokeOwnerShares(req.account.firebase_uid);
      await deleteUserPlan(req.account.firebase_uid);
      await revokeOwnerShares(req.account.firebase_uid);
      await deleteUserPlan(req.account.firebase_uid);
      await anonymizeUser(req.account.id);
      res.json({ ok: true });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post("/v1/billing/webhook", async (req, res) => {
    try {
      const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
      const signature = req.headers["x-razorpay-signature"];
      if (!verifyRazorpaySignature(raw, signature, config.razorpayWebhookSecret)) {
        res.status(400).json({ error: "Bad signature" });
        return;
      }
      const event = JSON.parse(raw.toString("utf8"));
      const eventId = event.event && (event.payload?.payment?.entity?.id || event.payload?.subscription?.entity?.id)
        ? `${event.event}:${event.payload?.payment?.entity?.id || ""}:${event.payload?.subscription?.entity?.id || ""}`
        : `${event.event || "unknown"}:${createHmac("sha256", "id").update(raw).digest("hex").slice(0, 16)}`;
      const subEntity = event.payload?.subscription?.entity;
      const payEntity = event.payload?.payment?.entity;
      let user = null;
      if (subEntity) user = await applyRazorpaySubscription(subEntity);
      if (!user && payEntity?.customer_id) user = await userByRazorpayCustomer(payEntity.customer_id);
      if (event.event === "subscription.charged" && user && payEntity) {
        const end = payEntity.created_at
          ? new Date((Number(payEntity.created_at) + 30 * 24 * 3600) * 1000)
          : periodFromSubscription(subEntity);
        await saveSubscription(user.id, {
          status: "active",
          current_period_end: end,
          cancel_at_period_end: 0,
          source: "razorpay",
        });
        await recordPayment({
          userId: user.id,
          paymentId: payEntity.id,
          orderId: payEntity.order_id,
          amount: payEntity.amount,
          currency: payEntity.currency,
          status: "captured",
          eventId,
        });
        await writeUserPlan(user.firebase_uid, user.id);
        await writeUserPayment(user.firebase_uid, { id: payEntity.id, amount: payEntity.amount, currency: payEntity.currency, status: "captured" });
      } else if (event.event === "payment.failed" && user && payEntity) {
        await saveSubscription(user.id, { status: "past_due" });
        await writeUserPlan(user.firebase_uid, user.id);
        await writeUserPayment(user.firebase_uid, { id: payEntity.id, amount: payEntity.amount, currency: payEntity.currency, status: "failed" });
        await recordPayment({
          userId: user.id,
          paymentId: payEntity.id,
          orderId: payEntity.order_id,
          amount: payEntity.amount,
          currency: payEntity.currency,
          status: "failed",
          eventId,
        });
      } else if (event.event === "subscription.cancelled" && user) {
        await saveSubscription(user.id, { status: "cancelled", cancel_at_period_end: 1 });
        await writeUserPlan(user.firebase_uid, user.id);
      }
      res.json({ ok: true });
    } catch (err) {
      sendError(res, err);
    }
  });

  const loginLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.post("/v1/admin/login", loginLimit, async (req, res) => {
    try {
      if (!config.adminJwtSecret) {
        res.status(503).json({ error: "Admin auth is not configured" });
        return;
      }
      const email = String(req.body?.email || "")
        .trim()
        .toLowerCase();
      const password = String(req.body?.password || "");
      const admin = await queryOne("SELECT * FROM admin_users WHERE email = ? LIMIT 1", [email]);
      if (!admin || !(await bcrypt.compare(password, admin.password_hash))) {
        res.status(401).json({ error: "Invalid email or password" });
        return;
      }
      await query("UPDATE admin_users SET last_login_at = UTC_TIMESTAMP(3) WHERE id = ?", [admin.id]);
      const token = jwt.sign({ sub: admin.id, email: admin.email }, config.adminJwtSecret, {
        expiresIn: "12h",
      });
      adminCookie(res, token, COOKIE_MAX);
      res.json({ admin: { id: String(admin.id), email: admin.email } });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post("/v1/admin/logout", (_req, res) => {
    adminCookie(res, "", 0);
    res.json({ ok: true });
  });

  app.get("/v1/admin/me", requireAdmin, (req, res) => {
    res.json({ admin: { id: String(req.admin.id), email: req.admin.email } });
  });

  app.get("/v1/admin/overview", requireAdmin, async (_req, res) => {
    try {
      const [[users]] = await Promise.all([
        queryOne(
          `SELECT
            COUNT(*) AS total,
            SUM(created_at >= UTC_TIMESTAMP(3) - INTERVAL 7 DAY) AS new7,
            SUM(created_at >= UTC_TIMESTAMP(3) - INTERVAL 30 DAY) AS new30
           FROM users WHERE deleted_at IS NULL`,
        ).then((row) => [row]),
      ]);
      const subs = await queryOne(
        `SELECT
          SUM(status = 'active' AND current_period_end > UTC_TIMESTAMP(3)) AS active,
          SUM(status = 'cancelled' AND cancel_at_period_end = 1 AND current_period_end > UTC_TIMESTAMP(3)) AS cancelling,
          SUM(status = 'past_due') AS past_due,
          SUM(status = 'active' AND source = 'comp' AND current_period_end > UTC_TIMESTAMP(3)) AS comps
         FROM subscriptions`,
      );
      const monthPay = await queryOne(
        `SELECT
          COALESCE(SUM(CASE WHEN status = 'captured' AND created_at >= DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-01') THEN amount ELSE 0 END), 0) AS month,
          COALESCE(SUM(CASE WHEN status = 'captured' THEN amount ELSE 0 END), 0) AS all_time,
          COALESCE(SUM(CASE WHEN status = 'failed' AND created_at >= UTC_TIMESTAMP(3) - INTERVAL 30 DAY THEN 1 ELSE 0 END), 0) AS failed30,
          COALESCE(SUM(CASE WHEN status = 'refunded' AND created_at >= UTC_TIMESTAMP(3) - INTERVAL 30 DAY THEN amount ELSE 0 END), 0) AS refunds30
         FROM payments`,
      );
      const active = Number(subs?.active || 0);
      const comps = Number(subs?.comps || 0);
      const paidActive = Math.max(0, active - comps);
      res.json({
        users: {
          total: Number(users?.total || 0),
          new7: Number(users?.new7 || 0),
          new30: Number(users?.new30 || 0),
        },
        subscriptions: {
          active,
          cancelling: Number(subs?.cancelling || 0),
          pastDue: Number(subs?.past_due || 0),
          comps,
        },
        mrrPaise: paidActive * config.proPaise,
        revenue: {
          monthPaise: Number(monthPay?.month || 0),
          allTimePaise: Number(monthPay?.all_time || 0),
          failed30: Number(monthPay?.failed30 || 0),
          refunds30Paise: Number(monthPay?.refunds30 || 0),
        },
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get("/v1/admin/users", requireAdmin, async (req, res) => {
    try {
      const { page, pageSize, offset } = pageOffset(req.query);
      const q = String(req.query.q || "").trim();
      const status = String(req.query.status || "").trim();
      const where = ["u.deleted_at IS NULL"];
      const params = {};
      if (q) {
        where.push("(u.email LIKE :q OR u.name LIKE :q)");
        params.q = `%${q}%`;
      }
      if (status) {
        where.push("s.status = :status");
        params.status = status;
      }
      const whereSql = where.join(" AND ");
      const count = await queryOne(
        `SELECT COUNT(*) AS n FROM users u LEFT JOIN subscriptions s ON s.user_id = u.id WHERE ${whereSql}`,
        params,
      );
      const rows = await query(
        `SELECT u.id, u.email, u.name, u.created_at, u.last_login_at,
                s.status, s.current_period_end, s.cancel_at_period_end, s.source
         FROM users u
         LEFT JOIN subscriptions s ON s.user_id = u.id
         WHERE ${whereSql}
         ORDER BY u.created_at DESC
         LIMIT ${pageSize} OFFSET ${offset}`,
        params,
      );
      res.json({
        page,
        pageSize,
        total: Number(count?.n || 0),
        users: rows.map(publicUserRow),
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get("/v1/admin/users/:id", requireAdmin, async (req, res) => {
    try {
      const user = await userById(req.params.id);
      if (!user || user.deleted_at) {
        res.status(404).json({ error: "User not found" });
        return;
      }
      const sub = await getSubscription(user.id);
      const payments = await query(
        "SELECT id, razorpay_payment_id, amount, currency, status, created_at FROM payments WHERE user_id = ? ORDER BY created_at DESC LIMIT 50",
        [user.id],
      );
      res.json({
        user: publicUserRow({ ...user, ...sub, status: sub?.status, current_period_end: sub?.current_period_end }),
        subscription: sub,
        license: licenseFromSubscription(sub),
        payments,
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post("/v1/admin/users/:id/comp", requireAdmin, async (req, res) => {
    try {
      const user = await userById(req.params.id);
      if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
      }
      const until = mysqlDate(req.body?.until);
      if (!until) {
        res.status(400).json({ error: "until (ISO date) is required" });
        return;
      }
      const sub = await saveSubscription(user.id, {
        status: "active",
        source: "comp",
        current_period_end: until,
        cancel_at_period_end: 0,
      });
      await audit(req.admin.id, "comp", user.id, { until });
      res.json({ license: licenseFromSubscription(sub) });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post("/v1/admin/users/:id/cancel", requireAdmin, async (req, res) => {
    try {
      const user = await userById(req.params.id);
      if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
      }
      const sub = await getSubscription(user.id);
      if (sub?.source === "razorpay" && sub.razorpay_subscription_id) {
        await cancelSubscription(sub.razorpay_subscription_id, true);
      }
      const next = await saveSubscription(user.id, {
        status: sub?.source === "comp" ? "cancelled" : "cancelled",
        cancel_at_period_end: 1,
        current_period_end: sub?.source === "comp" ? new Date() : undefined,
      });
      await audit(req.admin.id, "cancel", user.id, { source: sub?.source });
      res.json({ license: licenseFromSubscription(next) });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post("/v1/admin/payments/:id/refund", requireAdmin, async (req, res) => {
    try {
      const payment = await queryOne("SELECT * FROM payments WHERE id = ?", [req.params.id]);
      if (!payment) {
        res.status(404).json({ error: "Payment not found" });
        return;
      }
      if (payment.razorpay_payment_id) {
        await refundPayment(payment.razorpay_payment_id);
      }
      await query("UPDATE payments SET status = 'refunded' WHERE id = ?", [payment.id]);
      await audit(req.admin.id, "refund", payment.user_id, { paymentId: payment.id });
      res.json({ ok: true });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get("/v1/admin/subscriptions", requireAdmin, async (req, res) => {
    try {
      const { page, pageSize, offset } = pageOffset(req.query);
      const status = String(req.query.status || "").trim();
      const where = status ? "WHERE s.status = :status" : "";
      const params = status ? { status } : {};
      const count = await queryOne(
        `SELECT COUNT(*) AS n FROM subscriptions s JOIN users u ON u.id = s.user_id ${where}`,
        params,
      );
      const rows = await query(
        `SELECT s.*, u.email, u.name
         FROM subscriptions s
         JOIN users u ON u.id = s.user_id
         ${where}
         ORDER BY s.updated_at DESC
         LIMIT ${pageSize} OFFSET ${offset}`,
        params,
      );
      res.json({ page, pageSize, total: Number(count?.n || 0), subscriptions: rows });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get("/v1/admin/payments", requireAdmin, async (req, res) => {
    try {
      const { page, pageSize, offset } = pageOffset(req.query);
      const from = mysqlDate(req.query.from);
      const to = mysqlDate(req.query.to);
      const where = [];
      const params = {};
      if (from) {
        where.push("p.created_at >= :from");
        params.from = from;
      }
      if (to) {
        where.push("p.created_at <= :to");
        params.to = to;
      }
      const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
      const count = await queryOne(
        `SELECT COUNT(*) AS n FROM payments p ${whereSql}`,
        params,
      );
      const rows = await query(
        `SELECT p.*, u.email
         FROM payments p
         JOIN users u ON u.id = p.user_id
         ${whereSql}
         ORDER BY p.created_at DESC
         LIMIT ${pageSize} OFFSET ${offset}`,
        params,
      );
      res.json({ page, pageSize, total: Number(count?.n || 0), payments: rows });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get("/v1/admin/audit", requireAdmin, async (req, res) => {
    try {
      const { page, pageSize, offset } = pageOffset(req.query);
      const count = await queryOne("SELECT COUNT(*) AS n FROM admin_audit_log");
      const rows = await query(
        `SELECT a.id, a.action, a.target_user_id, a.meta_json, a.created_at, ad.email AS admin_email
         FROM admin_audit_log a
         JOIN admin_users ad ON ad.id = a.admin_id
         ORDER BY a.created_at DESC
         LIMIT ${pageSize} OFFSET ${offset}`,
      );
      res.json({ page, pageSize, total: Number(count?.n || 0), events: rows });
    } catch (err) {
      sendError(res, err);
    }
  });
}

function publicUserRow(row) {
  return {
    id: String(row.id),
    email: row.email,
    name: row.name,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
    status: row.status || "free",
    periodEnd: row.current_period_end,
    cancelAtPeriodEnd: Boolean(row.cancel_at_period_end),
    source: row.source || null,
  };
}
