import { Reveal } from "../reveal";

export function LocalFirst() {
  return (
    <section className="section" id="local">
      <div className="wrap">
        <p className="kicker">Local-first</p>
        <h2>Autosave on this machine. No account.</h2>
        <p>
          Work lands in IndexedDB. Save and open JSON canvas files. There is no cloud sync and no
          share link.
        </p>
        <Reveal className="grid motion">
          <article className="card">
            <strong>No multiplayer</strong>
            <span>Not planned for 1.x.</span>
          </article>
          <article className="card">
            <strong>No cloud</strong>
            <span>No cloud sync and no share link.</span>
          </article>
          <article className="card">
            <strong>Early version</strong>
            <span>Files stay on this machine as local JSON.</span>
          </article>
        </Reveal>
      </div>
    </section>
  );
}
