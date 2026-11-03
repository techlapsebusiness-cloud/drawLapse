export function apiBase(): string {
  return (import.meta.env.VITE_ADMIN_API_URL ?? "").replace(/\/$/, "");
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const res = await fetch(`${apiBase()}${path}`, { ...init, headers, credentials: "include" });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export type Overview = {
  users: { total: number; new7: number; new30: number };
  subscriptions: { active: number; cancelling: number; pastDue: number; comps: number };
  mrrPaise: number;
  revenue: { monthPaise: number; allTimePaise: number; failed30: number; refunds30Paise: number };
};

export type UserRow = {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  lastLoginAt: string;
  status: string;
  periodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  source: string | null;
};

export const adminApi = {
  login: (email: string, password: string) =>
    request<{ admin: { id: string; email: string } }>("/v1/admin/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  logout: () => request("/v1/admin/logout", { method: "POST" }),
  me: () => request<{ admin: { id: string; email: string } }>("/v1/admin/me"),
  overview: () => request<Overview>("/v1/admin/overview"),
  users: (q: string, status: string) =>
    request<{ users: UserRow[]; total: number }>(
      `/v1/admin/users?q=${encodeURIComponent(q)}&status=${encodeURIComponent(status)}`,
    ),
  user: (id: string) =>
    request<{
      user: UserRow;
      license: { tier: string; periodEnd: number | null; cancelAtPeriodEnd: boolean };
      payments: Array<{
        id: number;
        razorpay_payment_id: string | null;
        amount: number;
        currency: string;
        status: string;
        created_at: string;
      }>;
    }>(`/v1/admin/users/${id}`),
  comp: (id: string, until: string) =>
    request(`/v1/admin/users/${id}/comp`, { method: "POST", body: JSON.stringify({ until }) }),
  cancel: (id: string) => request(`/v1/admin/users/${id}/cancel`, { method: "POST" }),
  refund: (id: number) => request(`/v1/admin/payments/${id}/refund`, { method: "POST" }),
  subscriptions: (status: string) =>
    request<{ subscriptions: Array<Record<string, unknown>>; total: number }>(
      `/v1/admin/subscriptions?status=${encodeURIComponent(status)}`,
    ),
  payments: (from: string, to: string) =>
    request<{
      payments: Array<{
        id: number;
        email: string;
        amount: number;
        currency: string;
        status: string;
        created_at: string;
      }>;
      total: number;
    }>(`/v1/admin/payments?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  audit: () =>
    request<{
      events: Array<{
        id: number;
        action: string;
        admin_email: string;
        target_user_id: number | null;
        created_at: string;
      }>;
    }>("/v1/admin/audit"),
};

export function rupees(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}
