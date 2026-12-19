import { useState } from "react";
import { serializeScene, type Scene } from "../canvas/scene";
import { currentUser, signInWithGoogle } from "../auth";
import { publishShare, SHARE_EXPIRIES, type ShareExpiry } from "../share/cloud";
import { isPro } from "../plan";
import styles from "./shell.module.css";

const LABEL: Record<ShareExpiry, string> = {
  "24h": "24 hours",
  "7d": "7 days",
  never: "Never",
  "30d": "30 days",
};

export function ShareSheet({ canvasId, scene, onClose }: { canvasId: string; scene: Scene; onClose: () => void }) {
  const [expiry, setExpiry] = useState<ShareExpiry>("7d");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsAuth, setNeedsAuth] = useState(currentUser() === null);

  const signIn = (): void => {
    setError("");
    setBusy(true);
    signInWithGoogle()
      .then(() => setNeedsAuth(currentUser() === null))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not sign in."))
      .finally(() => setBusy(false));
  };

  const share = (): void => {
    if (!isPro()) {
      setError("Share links are part of Pro.");
      return;
    }
    const user = currentUser();
    if (!user) {
      setNeedsAuth(true);
      return;
    }
    setBusy(true);
    setError("");
    publishShare({ ownerUid: user.uid, canvasId, name: scene.name, json: serializeScene(scene), expiry })
      .then(async (url) => {
        setLink(url);
        try {
          await navigator.clipboard.writeText(url);
        } catch {
          /* the field stays selected so it can be copied by hand */
        }
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not create the link."))
      .finally(() => setBusy(false));
  };

  return (
    <div className={styles.scrim} onPointerDown={onClose}>
      <div className={`${styles.modal} ${styles.sheet}`} role="dialog" aria-label="Share" onPointerDown={(e) => e.stopPropagation()}>
        <div className={styles.modalHead}>
          <strong>Share</strong>
          <button type="button" className={styles.btn} aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        <p className={styles.note}>A shared link uploads an encrypted copy. The key stays in the link, after #, and is not sent to us.</p>
        <div className={styles.choiceRow} role="radiogroup" aria-label="Expiry">
          {SHARE_EXPIRIES.map((item) => (
            <button key={item} type="button" className={styles.choice} aria-pressed={expiry === item} onClick={() => setExpiry(item)}>
              {LABEL[item]}
            </button>
          ))}
        </div>
        {needsAuth ? (
          <button type="button" className={styles.btn} disabled={busy} onClick={signIn}>
            Sign in with Google
          </button>
        ) : (
          <button type="button" className={styles.btn} disabled={busy} onClick={share}>
            {busy ? "Creating…" : "Create link"}
          </button>
        )}
        {link ? (
          <input className={styles.field} readOnly value={link} aria-label="Share link" onFocus={(e) => e.currentTarget.select()} />
        ) : null}
        {error ? <p className={styles.errorText}>{error}</p> : null}
      </div>
    </div>
  );
}
