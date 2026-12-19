import { createCheckoutOrder, startSubscribe, verifyCheckoutPayment } from "./api";
import { getIdToken } from "./auth";
import { persistServerLicense, readServerLicense, type LicenseSnapshot } from "./license";
import { setActivating } from "./plan";

export const PRO_CHECKOUT_PAISE = 29900;

type RazorpayCheckout = {
  open: () => void;
  on: (event: string, handler: (response: { error?: { description?: string } }) => void) => void;
};

type CheckoutSuccess = {
  razorpay_payment_id?: string;
  razorpay_order_id?: string;
  razorpay_signature?: string;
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

/**
 * Opens Razorpay subscription checkout. A successful client callback does not
 * unlock Pro; the caller waits for the user doc after the webhook lands.
 */
export async function openProSubscription(): Promise<"paid" | "cancelled"> {
  const token = await getIdToken();
  if (!token) throw new Error("Sign in first.");
  const keyId = import.meta.env.VITE_RAZORPAY_KEY_ID;
  if (!keyId) throw new Error("Razorpay is not configured.");
  await loadCheckout();
  const started = await startSubscribe(token);
  if (!window.Razorpay) throw new Error("Razorpay Checkout is unavailable.");
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void): void => {
      if (settled) return;
      settled = true;
      fn();
    };
    try {
      const checkout = new window.Razorpay!({
        key: started.keyId || keyId,
        subscription_id: started.subscriptionId,
        name: "drawLapse",
        description: "Pro · ₹299/month",
        theme: { color: "#6965db" },
        handler: () => {
          setActivating(true);
          finish(() => resolve("paid"));
        },
        modal: {
          ondismiss: () => finish(() => resolve("cancelled")),
        },
      });
      checkout.on("payment.failed", (response) => {
        finish(() => reject(new Error(response.error?.description || "Payment failed.")));
      });
      checkout.open();
    } catch (err) {
      reject(err);
    }
  });
}

export async function openProCheckout(): Promise<LicenseSnapshot | null> {
  const token = await getIdToken();
  if (!token) throw new Error("Sign in first.");
  const keyId = import.meta.env.VITE_RAZORPAY_KEY_ID;
  if (!keyId) throw new Error("Razorpay is not configured.");
  await loadCheckout();
  const order = await createCheckoutOrder(token, {
    amount: PRO_CHECKOUT_PAISE,
    currency: "INR",
    receipt: `dl_${Date.now()}`,
  });
  const current = readServerLicense();
  if (!window.Razorpay) throw new Error("Razorpay Checkout is unavailable.");
  return new Promise((resolve, reject) => {
    let settled = false;
    let verifying = false;
    const finish = (fn: () => void): void => {
      if (settled) return;
      settled = true;
      fn();
    };
    try {
      const checkout = new window.Razorpay!({
        key: keyId,
        order_id: order.order_id,
        amount: order.amount,
        currency: order.currency,
        name: "drawLapse",
        description: "Pro · ₹299 for 30 days",
        prefill: { email: current?.email, name: current?.name },
        theme: { color: "#6965db" },
        handler: (response: CheckoutSuccess) => {
          verifying = true;
          void verifyCheckoutPayment(token, {
            razorpay_order_id: response.razorpay_order_id || "",
            razorpay_payment_id: response.razorpay_payment_id || "",
            razorpay_signature: response.razorpay_signature || "",
          })
            .then((verified) => {
              if (!verified.ok || verified.license?.tier !== "pro") {
                finish(() => reject(new Error("Payment received, but it does not cover Pro.")));
                return;
              }
              const next: LicenseSnapshot = {
                ...verified.license,
                email: current?.email,
                name: current?.name,
              };
              persistServerLicense(next);
              finish(() => resolve(next));
            })
            .catch((err: unknown) => {
              finish(() => reject(err instanceof Error ? err : new Error("Payment could not be verified.")));
            });
        },
        modal: {
          ondismiss: () => {
            if (verifying) return;
            finish(() => resolve(null));
          },
        },
      });
      checkout.on("payment.failed", (response) => {
        finish(() => reject(new Error(response.error?.description || "Payment failed.")));
      });
      checkout.open();
    } catch (err) {
      reject(err);
    }
  });
}
