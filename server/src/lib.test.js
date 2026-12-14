import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
import { test } from "node:test";
import { licenseFromSubscription, parseCheckoutAmount, verifyCheckoutSignature, verifyRazorpaySignature } from "./lib.js";

test("active subscription in the future is Pro", () => {
  const end = new Date(Date.now() + 86400000).toISOString();
  const license = licenseFromSubscription({
    status: "active",
    current_period_end: end,
    cancel_at_period_end: 0,
  });
  assert.equal(license.tier, "pro");
  assert.ok(license.periodEnd > Date.now());
});

test("cancelled but still in paid period stays Pro", () => {
  const end = new Date(Date.now() + 86400000).toISOString();
  const license = licenseFromSubscription({
    status: "cancelled",
    current_period_end: end,
    cancel_at_period_end: 1,
  });
  assert.equal(license.tier, "pro");
  assert.equal(license.cancelAtPeriodEnd, true);
});

test("expired or free is not Pro", () => {
  assert.equal(licenseFromSubscription(null).tier, "free");
  assert.equal(licenseFromSubscription({ status: "free" }).tier, "free");
  const end = new Date(Date.now() - 1000).toISOString();
  assert.equal(
    licenseFromSubscription({ status: "active", current_period_end: end }).tier,
    "free",
  );
});

test("checkout amount rejects values under 100 paise", () => {
  assert.equal(parseCheckoutAmount(99), null);
  assert.equal(parseCheckoutAmount(100.5), null);
  assert.equal(parseCheckoutAmount("10.5"), null);
  assert.equal(parseCheckoutAmount(undefined), null);
  assert.equal(parseCheckoutAmount(100), 100);
  assert.equal(parseCheckoutAmount("29900"), 29900);
});

test("checkout signatures use order id, payment id, and the key secret", () => {
  const orderId = "order_test";
  const paymentId = "pay_test";
  assert.equal(verifyCheckoutSignature(orderId, paymentId, "deadbeef", "secret"), false);
  assert.equal(verifyCheckoutSignature("", paymentId, "abc", "secret"), false);
  const sig = createHmac("sha256", "secret").update(`${orderId}|${paymentId}`).digest("hex");
  assert.equal(verifyCheckoutSignature(orderId, paymentId, sig, "secret"), true);
  assert.equal(verifyCheckoutSignature(orderId, paymentId, sig, "other"), false);
});

test("webhook signatures match HMAC hex", () => {
  const body = Buffer.from('{"event":"subscription.charged"}');
  const ok = verifyRazorpaySignature(body, "deadbeef", "secret");
  assert.equal(ok, false);
  const sig = createHmac("sha256", "secret").update(body).digest("hex");
  assert.equal(verifyRazorpaySignature(body, sig, "secret"), true);
});
