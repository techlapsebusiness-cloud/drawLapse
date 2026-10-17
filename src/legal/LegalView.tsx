import { SiteFooter } from "../landing/chrome";
import "../landing/landing.css";

type PolicyLink = { slug: string; title: string; href: string };
type Heading = { id: string; text: string };

type LegalDoc = {
  slug: string;
  title: string;
  description: string;
  updated: string;
  summary: string;
  headings: Heading[];
  bodyHtml: string;
  policies: PolicyLink[];
};

function readLegal(): LegalDoc | null {
  const node = document.getElementById("ic-legal");
  if (!node?.textContent) return null;
  try {
    return JSON.parse(node.textContent) as LegalDoc;
  } catch {
    return null;
  }
}

export function LegalView() {
  const doc = readLegal();
  if (!doc) return <p>Policy missing.</p>;
  return (
    <div className="page">
      <header className="nav">
        <div className="wrap navInner">
          <a className="navBrand" href="/">
            drawLapse
          </a>
        </div>
      </header>
      <div className="wrap legalLayout">
        <aside className="legalAside">
          <p className="kicker">Policies</p>
          <nav className="legalSwitch" aria-label="Policies">
            {doc.policies.map((item) => (
              <a key={item.slug} href={item.href} aria-current={item.slug === doc.slug ? "page" : undefined}>
                {item.title}
              </a>
            ))}
          </nav>
          {doc.headings.length ? (
            <nav className="legalToc" aria-label="On this page">
              <p className="kicker">On this page</p>
              {doc.headings.map((item) => (
                <a key={item.id} href={`#${item.id}`}>
                  {item.text}
                </a>
              ))}
            </nav>
          ) : null}
        </aside>
        <article className="legalMain">
          <p className="kicker">{doc.updated ? `Updated ${doc.updated}` : "Legal"}</p>
          <h1>{doc.title}</h1>
          {doc.summary ? (
            <div className="legalSummary">
              <strong>In plain language</strong>
              <p>{doc.summary}</p>
            </div>
          ) : null}
          <div className="legalBody" dangerouslySetInnerHTML={{ __html: doc.bodyHtml }} />
        </article>
      </div>
      <SiteFooter />
    </div>
  );
}
