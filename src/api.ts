import type { LicenseSnapshot } from "./license";

export type SessionUser = { id: string; email: string; name: string };
export type SessionPayload = { user: SessionUser; license: LicenseSnapshot };

export function apiBase(): string {
  return (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
}

async function request<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const base = apiBase();
  if (!base) {
    throw new Error("API is not configured");
  }
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const res = await fetch(`${base}${path}`, { ...init, headers });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export async function createSession(token: string): Promise<SessionPayload> {
  return request("/v1/session", token, { method: "POST" });
}

export async function fetchMe(token: string): Promise<SessionPayload> {
  return request("/v1/me", token);
}

export async function startSubscribe(token: string): Promise<{ keyId: string; subscriptionId: string }> {
  return request("/v1/billing/subscribe", token, { method: "POST" });
}

export async function createCheckoutOrder(
  token: string,
  body: { amount: number; currency: string; receipt?: string },
): Promise<{ order_id: string; amount: number; currency: string }> {
  return request("/api/create-order", token, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function verifyCheckoutPayment(
  token: string,
  body: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  },
): Promise<{ ok: true; license: LicenseSnapshot }> {
  return request("/api/verify-payment", token, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function cancelSubscribe(token: string): Promise<{ license: LicenseSnapshot }> {
  return request("/v1/billing/cancel", token, { method: "POST" });
}

export async function deleteAccount(token: string): Promise<void> {
  await request("/v1/account", token, { method: "DELETE" });
}
