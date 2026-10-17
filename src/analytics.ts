const UTM_KEY = "ic-utm";
const CONSENT_KEY = "ic-consent";
const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "gclid",
  "wbraid",
  "gbraid",
] as const;

export type TrackEvent = "landing_cta_click" | "signup_complete";

export function captureLandingParams(): void {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  const stored = readUtms();
  let dirty = false;
  for (const key of UTM_KEYS) {
    const value = params.get(key);
    if (value) {
      stored[key] = value;
      dirty = true;
    }
  }
  if (dirty) sessionStorage.setItem(UTM_KEY, JSON.stringify(stored));
}

export function readUtms(): Record<string, string> {
  try {
    const raw = sessionStorage.getItem(UTM_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Record<string, string>;
  } catch {
    return {};
  }
}

export function adsConsent(): boolean {
  return localStorage.getItem(CONSENT_KEY) === "ads";
}

export function setAdsConsent(on: boolean): void {
  if (on) localStorage.setItem(CONSENT_KEY, "ads");
  else localStorage.setItem(CONSENT_KEY, "essential");
}

export function track(event: TrackEvent): void {
  captureLandingParams();
  const detail = { event, ...readUtms() };
  window.dispatchEvent(new CustomEvent("ic-track", { detail }));
  if (event === "signup_complete" && adsConsent()) {
    const gtag = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag;
    gtag?.("event", "conversion", { send_to: import.meta.env.VITE_GOOGLE_ADS_SEND_TO, ...readUtms() });
    gtag?.("event", event, readUtms());
  }
}
