import { createHmac, timingSafeEqual } from "node:crypto";

export function licenseFromSubscription(sub) {
  if (!sub || sub.status === "free" || !sub.current_period_end) {
    return {
      tier: "free",
      periodEnd: null,
      cancelAtPeriodEnd: Boolean(sub?.cancel_at_period_end),
    };
  }
  const periodEnd = new Date(sub.current_period_end).getTime();
  if (!Number.isFinite(periodEnd)) {
    return { tier: "free", periodEnd: null, cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end) };
  }
  const stillCovered = periodEnd > Date.now();
  return {
    tier: stillCovered ? "pro" : "free",
    periodEnd,
    cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
  };
}

export function verifyRazorpaySignature(rawBody, signature, secret) {
  if (!secret || !signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function verifyCheckoutSignature(orderId, paymentId, signature, secret) {
  if (!orderId || !paymentId || !signature || !secret) return false;
  return verifyRazorpaySignature(`${orderId}|${paymentId}`, signature, secret);
}

export function parseCheckoutAmount(value) {
  const raw = typeof value === "string" ? value.trim() : value;
  if (typeof raw === "string" && !/^\d+$/.test(raw)) return null;
  const amount = Number(raw);
  if (!Number.isInteger(amount) || amount < 100) return null;
  return amount;
}

export function serializeCookie(name, value, opts = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${opts.path || "/"}`);
  if (opts.maxAge != null) parts.push(`Max-Age=${opts.maxAge}`);
  if (opts.httpOnly) parts.push("HttpOnly");
  if (opts.secure) parts.push("Secure");
  if (opts.sameSite) parts.push(`SameSite=${opts.sameSite}`);
  return parts.join("; ");
}

export function readCookie(header, name) {
  if (!header) return "";
  for (const part of header.split(";")) {
    const [rawKey, ...rest] = part.split("=");
    if (rawKey?.trim() === name) return decodeURIComponent(rest.join("=").trim());
  }
  return "";
}

export function asDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function mysqlDate(value) {
  const date = asDate(value);
  if (!date) return null;
  return date.toISOString().slice(0, 23).replace("T", " ");
}

export function pageOffset(query) {
  const page = Math.max(1, Number(query.page || 1) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(query.pageSize || 25) || 25));
  return { page, pageSize, offset: (page - 1) * pageSize };
}
