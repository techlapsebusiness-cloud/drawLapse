import { getIdToken } from "./auth";
import { startSubscribe } from "./api";
import { persistServerLicense, readServerLicense, type LicenseSnapshot } from "./license";

type RazorpayCheckout = {
  open: () => void;
};

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayCheckout;
  }
}

function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>("script[data-razorpay]");
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Could not load Razorpay")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.dataset.razorpay = "1";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load Razorpay"));
    document.head.appendChild(script);
  });
}

export async function openProCheckout(): Promise<LicenseSnapshot | null> {
  const token = await getIdToken();
  if (!token) throw new Error("Sign in first.");
  await loadCheckout();
  const { keyId, subscriptionId } = await startSubscribe(token);
  const current = readServerLicense();
  if (!window.Razorpay) throw new Error("Razorpay Checkout is unavailable.");
  return new Promise((resolve, reject) => {
    try {
      const checkout = new window.Razorpay!({
        key: keyId,
        subscription_id: subscriptionId,
        name: "drawLapse",
        description: "Pro · ₹299 / month",
        prefill: { email: current?.email, name: current?.name },
        theme: { color: "#6965db" },
        handler: () => {
          const next: LicenseSnapshot = {
            tier: "pro",
            periodEnd: Date.now() + 30 * 24 * 3600 * 1000,
            cancelAtPeriodEnd: false,
            email: current?.email,
            name: current?.name,
          };
          persistServerLicense(next);
          resolve(next);
        },
        modal: {
          ondismiss: () => resolve(null),
        },
      });
      checkout.open();
    } catch (err) {
      reject(err);
    }
  });
}
