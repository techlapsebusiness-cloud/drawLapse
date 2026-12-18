import { Reveal } from "../reveal";

export function LocalFirst() {
  return (
    <section className="section" id="local">
      <div className="wrap">
        <p className="kicker">On this device</p>
        <h2>Your drawings stay on your device.</h2>
        <p>
          Sign in with Google to open the canvas. A shared link uploads an encrypted copy that we cannot read — the key
          lives in the link itself, not on our servers.
        </p>
        <p>
          Work lands in IndexedDB. Export JSON to keep a backup. The account carries your subscription and the links you
          can turn off. We never see your card details.
        </p>
        <Reveal className="grid motion">
          <article className="card">
            <strong>What we store</strong>
            <span>Name and email. Subscription status. For a shared link, an encrypted file and its name and expiry — not the key.</span>
          </article>
          <article className="card">
            <strong>What we never store</strong>
            <span>A drawing we can read. Your card details. The key in a share link.</span>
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
