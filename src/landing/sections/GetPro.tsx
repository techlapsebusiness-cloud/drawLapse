import { useState, type FormEvent } from "react";
import { checkoutReady, persistLicenseKey, verifyLicenseKey } from "../../license";
import { Reveal } from "../reveal";

export function GetPro() {
  const [key, setKey] = useState("");
  const [status, setStatus] = useState("");
  const checkout = checkoutReady();

  const redeem = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const payload = await verifyLicenseKey(key);
    if (!payload) {
      setStatus("That key is not valid on this machine.");
      return;
    }
    persistLicenseKey(key.trim());
    setStatus("Pro is unlocked on this browser.");
  };

  return (
    <section className="section ctaSection" id="get-pro">
      <div className="wrap">
        <Reveal className="ctaBand">
          <p className="kicker">Draw. Play. Replay.</p>
          <h2>Draw the system. Play the flow. Export the replay.</h2>
          <div className="ctas heroCtas">
            <a className="btn btnPrimary" href="/canvas">
              Open the canvas
            </a>
            <a className="btn btnGhost" href="#license">
              Get Pro
            </a>
          </div>
        </Reveal>
        <Reveal className="licenceCard" id="license">
          <h3>Get Pro. Drawings stay on your device.</h3>
          <p>
            Sign in with Google to carry the subscription. A shared link uploads an encrypted copy that we cannot read.
            Checkout never sends card details to drawLapse.
          </p>
          <div className="ctas">
            {checkout ? (
              <a className="btn btnPrimary" href="/canvas?subscribe=1">
                Pay with Razorpay
              </a>
            ) : (
              <p className="priceNote">
                Razorpay checkout is not configured in this build. Paste a key below after purchase,
                or sign in on the canvas once the API is connected.
              </p>
            )}
          </div>
          <form className="redeem" onSubmit={(event) => void redeem(event)}>
            <label htmlFor="license-key">Already have a key?</label>
            <input
              id="license-key"
              name="license"
              value={key}
              autoComplete="off"
              spellCheck={false}
              placeholder="ic1.…"
              onChange={(event) => setKey(event.target.value)}
            />
            <button className="btn btnGhost" type="submit">
              Unlock Pro
            </button>
          </form>
          {status ? <p>{status}</p> : null}
        </Reveal>
      </div>
    </section>
  );
}
