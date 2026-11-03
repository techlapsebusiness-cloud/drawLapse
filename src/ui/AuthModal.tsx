import { useEffect, useState } from "react";
import { currentUser, signInWithGoogle, syncSession } from "../auth";
import { track } from "../analytics";
import styles from "./AuthModal.module.css";

export function AuthModal({ error: gateError }: { error?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(gateError ?? "");

  useEffect(() => {
    setError(gateError ?? "");
  }, [gateError]);

  const signIn = async (): Promise<void> => {
    setBusy(true);
    setError("");
    try {
      const existing = currentUser();
      if (existing) await syncSession(existing);
      else await signInWithGoogle();
      track("signup_complete");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed.");
      setBusy(false);
    }
  };

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="auth-title">
      <div className={styles.panel}>
        <p className={styles.brand}>drawLapse</p>
        <h1 id="auth-title">Sign in with Google to open the canvas</h1>
        <p className={styles.lede}>
          Your drawings never leave your device — the account exists only to carry your subscription
          across devices.
        </p>
        <div className={styles.lists}>
          <div>
            <h2>What we store</h2>
            <ul>
              <li>Name and email</li>
              <li>Subscription status and period end</li>
            </ul>
          </div>
          <div>
            <h2>What we never store</h2>
            <ul>
              <li>Your drawings</li>
              <li>Your card details</li>
            </ul>
          </div>
        </div>
        <button className={styles.google} type="button" onClick={() => void signIn()} disabled={busy}>
          {busy ? "Opening Google…" : "Continue with Google"}
        </button>
        {error ? <p className={styles.error}>{error}</p> : null}
        <p className={styles.consent}>
          By signing in you consent to Techlapse storing your name, email, and subscription status,
          as set out in the <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>.
        </p>
      </div>
    </div>
  );
}
