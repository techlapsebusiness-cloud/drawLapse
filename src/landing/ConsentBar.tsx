import { useState } from "react";
import { setAdsConsent } from "../analytics";

export function ConsentBar() {
  const [open, setOpen] = useState(() => !localStorage.getItem("ic-consent"));

  if (!open) return null;

  return (
    <div className="consentBar" role="dialog" aria-label="Measurement consent">
      <p>
        Optional ads measurement is off until you allow it. We do not combine ad-platform data with
        your account.{" "}
        <a href="/privacy">Privacy</a>
      </p>
      <div className="consentActions">
        <button
          type="button"
          className="btn btnGhost"
          onClick={() => {
            setAdsConsent(false);
            setOpen(false);
          }}
        >
          Essential only
        </button>
        <button
          type="button"
          className="btn btnPrimary"
          onClick={() => {
            setAdsConsent(true);
            setOpen(false);
          }}
        >
          Allow ads measurement
        </button>
      </div>
    </div>
  );
}
