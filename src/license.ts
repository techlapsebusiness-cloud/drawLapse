export type LicenseTier = "free" | "pro";

export type LicensePayload = {
  v: 1;
  tier: "pro";
  exp: number;
};

const STORAGE_KEY = "ic-license";
const PUBLIC_SPKI_B64 =
  "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEHfvdvDCR/Xu9swRS8VbXzfM2xhVS9DE7PVnKWbdEAPhNKcLes+w7Zl2pMfrqZsAu++mM5xkTcsBgrMxQ95lVrA==";

const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

export function subscribeLicense(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function readStoredLicenseKey(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function persistLicenseKey(key: string): void {
  try {
    if (key) localStorage.setItem(STORAGE_KEY, key);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  notify();
}

export async function verifyLicenseKey(key: string): Promise<LicensePayload | null> {
  const parts = key.trim().split(".");
  if (parts.length !== 3 || parts[0] !== "ic1" || !parts[1] || !parts[2]) return null;
  try {
    const payloadBytes = base64UrlToBytes(parts[1]);
    const signature = base64UrlToBytes(parts[2]);
    const payload = JSON.parse(new TextDecoder().decode(payloadBytes)) as LicensePayload;
    if (payload.v !== 1 || payload.tier !== "pro") return null;
    if (payload.exp !== 0 && payload.exp < Date.now()) return null;
    const cryptoKey = await importPublicKey();
    const ok = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      cryptoKey,
      signature.buffer as ArrayBuffer,
      payloadBytes.buffer as ArrayBuffer,
    );
    return ok ? payload : null;
  } catch {
    return null;
  }
}

export async function currentTier(): Promise<LicenseTier> {
  const key = readStoredLicenseKey();
  if (!key) return "free";
  const payload = await verifyLicenseKey(key);
  return payload ? "pro" : "free";
}

export function paymentLink(): string {
  return import.meta.env.VITE_RAZORPAY_PAYMENT_LINK ?? "";
}

async function importPublicKey(): Promise<CryptoKey> {
  const raw = Uint8Array.from(atob(PUBLIC_SPKI_B64), (char) => char.charCodeAt(0));
  return crypto.subtle.importKey("spki", raw, { name: "ECDSA", namedCurve: "P-256" }, false, [
    "verify",
  ]);
}

function base64UrlToBytes(value: string): Uint8Array {
  const pad = value.length % 4 === 0 ? "" : "=".repeat(4 - (value.length % 4));
  const b64 = value.replace(/-/g, "+").replace(/_/g, "/") + pad;
  return Uint8Array.from(atob(b64), (char) => char.charCodeAt(0));
}
