import type { ReactNode } from "react";
import { CanvasCta } from "./CanvasCta";

export function SiteNav() {
  return (
    <header className="nav">
      <div className="wrap navInner">
        <a className="navBrand" href="/">
          drawLapse
        </a>
        <nav className="navLinks" aria-label="Marketing">
          <a href="/#live">Live</a>
          <a href="/#pricing">Pricing</a>
          <a href="/learn">Learn</a>
          <CanvasCta className="btn btnPrimary navCta">Open the canvas</CanvasCta>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter({ learn = true }: { learn?: boolean }) {
  return (
    <footer className="footer">
      <div className="wrap footerInner">
        <span className="credit">
          Made with
          <svg className="heart" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M8 14s-6-3.8-6-8.1C2 3.7 3.7 2 5.8 2c1.2 0 2.2.6 2.2 1.6C8 2.6 9 2 10.2 2 12.3 2 14 3.7 14 5.9 14 10.2 8 14 8 14z" />
          </svg>
          by Techlapse
        </span>
        <nav className="footerLinks" aria-label="Footer">
          {learn ? <a href="/learn">Learn</a> : null}
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
          <a href="/refunds">Refunds</a>
          <a href="/contact">Contact</a>
        </nav>
      </div>
    </footer>
  );
}

export function MarketingShell({ children }: { children: ReactNode }) {
  return (
    <div className="page">
      <SiteNav />
      {children}
      <SiteFooter />
    </div>
  );
}
