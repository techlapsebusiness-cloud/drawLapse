import { useEffect, useRef, useState } from "react";
import { cancelSubscribe } from "../api";
import { getIdToken, signOutUser } from "../auth";
import { openProCheckout } from "../checkout";
import {
  checkoutReady,
  persistServerLicense,
  readServerLicense,
  subscribeLicense,
} from "../license";
import { useLicenseTier } from "./useLicense";
import { useUI } from "./store";
import { useFocusTrap } from "./useFocusTrap";
import styles from "./AccountSheet.module.css";

function formatDate(ms: number | null | undefined): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function AccountSheet() {
  const open = useUI((s) => s.accountOpen);
  const setOpen = useUI((s) => s.setAccountOpen);
  const tier = useLicenseTier();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [snap, setSnap] = useState(readServerLicense);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, open);

  useEffect(() => subscribeLicense(() => setSnap(readServerLicense())), []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("subscribe") === "1") setOpen(true);
  }, [setOpen]);

  if (!open) return null;

  const subscribe = async (): Promise<void> => {
    setBusy("pay");
    setError("");
    setNotice("");
    try {
      const next = await openProCheckout();
      if (!next) setNotice("Payment cancelled.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed.");
    } finally {
      setBusy("");
    }
  };

  const cancel = async (): Promise<void> => {
    setBusy("cancel");
    setError("");
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Sign in first.");
      const next = await cancelSubscribe(token);
      persistServerLicense({ ...next.license, email: snap?.email, name: snap?.name });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel.");
    } finally {
      setBusy("");
    }
  };

  const signOut = async (): Promise<void> => {
    setBusy("out");
    await signOutUser();
    setOpen(false);
  };

  return (
    <div ref={dialogRef} className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="account-title">
      <div className={styles.panel}>
        <div className={styles.head}>
          <h2 id="account-title">Account</h2>
          <button type="button" className={styles.close} onClick={() => setOpen(false)} aria-label="Close">
            Close
          </button>
        </div>
        <p className={styles.email}>{snap?.email || "Signed in with Google"}</p>
        <dl className={styles.meta}>
          <div>
            <dt>Plan</dt>
            <dd>{tier === "pro" ? "Pro" : "Free"}</dd>
          </div>
          <div>
            <dt>Period end</dt>
            <dd>{formatDate(snap?.periodEnd)}</dd>
          </div>
        </dl>
        {snap?.cancelAtPeriodEnd && tier === "pro" ? (
          <p className={styles.note}>Cancels at period end. You keep Pro until then.</p>
        ) : null}
        {notice ? <p className={styles.note}>{notice}</p> : null}
        {error ? <p className={styles.error}>{error}</p> : null}
        <div className={styles.actions}>
          {tier === "free" && checkoutReady() ? (
            <button type="button" className={styles.primary} onClick={() => void subscribe()} disabled={!!busy}>
              {busy === "pay" ? "Opening checkout…" : "Get Pro · ₹299"}
            </button>
          ) : null}
          {tier === "pro" && !snap?.cancelAtPeriodEnd ? (
            <button type="button" className={styles.ghost} onClick={() => void cancel()} disabled={!!busy}>
              {busy === "cancel" ? "Cancelling…" : "Cancel subscription"}
            </button>
          ) : null}
          <button type="button" className={styles.ghost} onClick={() => void signOut()} disabled={!!busy}>
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
