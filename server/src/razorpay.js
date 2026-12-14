import Razorpay from "razorpay";
import { config } from "./config.js";

let client = null;

export function razorpay() {
  if (!config.razorpayKeyId || !config.razorpayKeySecret) {
    const err = new Error("Razorpay is not configured");
    err.status = 503;
    throw err;
  }
  if (!client) {
    client = new Razorpay({
      key_id: config.razorpayKeyId,
      key_secret: config.razorpayKeySecret,
    });
  }
  return client;
}

export async function ensureCustomer(email, name, existingId) {
  const rzp = razorpay();
  if (existingId) {
    try {
      const found = await rzp.customers.fetch(existingId);
      if (found?.id) return found.id;
    } catch {
      /* create a new customer */
    }
  }
  const created = await rzp.customers.create({
    name: name || email,
    email,
    fail_existing: 0,
  });
  return created.id;
}

export async function createSubscription(customerId) {
  if (!config.razorpayPlanId) {
    const err = new Error("Razorpay plan is not configured");
    err.status = 503;
    throw err;
  }
  return razorpay().subscriptions.create({
    plan_id: config.razorpayPlanId,
    customer_id: customerId,
    total_count: 120,
    customer_notify: 1,
    quantity: 1,
  });
}

export async function cancelSubscription(subscriptionId, cancelAtCycleEnd = true) {
  return razorpay().subscriptions.cancel(subscriptionId, cancelAtCycleEnd);
}

export async function refundPayment(paymentId) {
  return razorpay().payments.refund(paymentId);
}

export async function createOrder({ amount, currency, receipt, notes }) {
  return razorpay().orders.create({
    amount,
    currency,
    receipt,
    notes,
  });
}

export async function fetchOrder(orderId) {
  return razorpay().orders.fetch(orderId);
}
