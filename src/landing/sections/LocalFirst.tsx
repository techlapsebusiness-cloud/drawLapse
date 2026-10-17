import { Reveal } from "../reveal";

export function LocalFirst() {
  return (
    <section className="section" id="local">
      <div className="wrap">
        <p className="kicker">On this device</p>
        <h2>Your drawings stay on your device.</h2>
        <p>
          Sign in with Google to open the canvas. Your drawings never leave your device — the account
          exists only to carry your subscription across devices.
        </p>
        <p>
          Work lands in IndexedDB. Save and open JSON canvas files. There is no cloud sync and no
          share link. We never see your card details.
        </p>
        <Reveal className="grid motion">
          <article className="card">
            <strong>What we store</strong>
            <span>Name and email. Subscription status and period end.</span>
          </article>
          <article className="card">
            <strong>What we never store</strong>
            <span>Your drawings. Your card details.</span>
          </article>
          <article className="card">
            <strong>If you stop paying</strong>
            <span>The files are local JSON. They stay yours. The app keeps opening them.</span>
          </article>
        </Reveal>
        <p>
          <a href="/learn/saved-locally">Learn: saved on this machine</a>
        </p>
      </div>
    </section>
  );
}
