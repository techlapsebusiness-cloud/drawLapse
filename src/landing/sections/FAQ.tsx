import { useState } from "react";
import { Reveal } from "../reveal";

const FAQS = [
  {
    q: "Why do I need an account?",
    a: "Sign in with Google to open the canvas. Your drawings never leave your device — the account exists only to carry your subscription across devices.",
  },
  {
    q: "Is my work stored on your servers?",
    a: "No. Autosave uses IndexedDB in this browser. You can also save and open JSON files on disk. Drawings are never uploaded.",
  },
  {
    q: "What happens to my drawings if I stop paying?",
    a: "They are local JSON. They stay yours. The app keeps opening them. Video export returns to Free limits: 720p, 4 seconds, watermarked.",
  },
  {
    q: "Is this Excalidraw?",
    a: "No. The canvas engine is custom. It is not Excalidraw, not Excalidraw-based, and not a tldraw fork. The only Excalidraw-related dependency is the laser-pointer library for the fading red trail.",
  },
  {
    q: 'What does "replay" mean?',
    a: "A looping video of the live diagram — particles, stamps, and logos still in motion. It is not stroke-by-stroke playback, a timeline editor, or hosted video.",
  },
  {
    q: "Can I use exported videos commercially?",
    a: "Yes. The file is yours. Page exports still include the Techlapse footer. Free video carries a watermark; Pro does not.",
  },
  {
    q: "Is there collaboration?",
    a: "No. There is no multiplayer, no cloud sync, and no share link.",
  },
  {
    q: "Do you store my card details?",
    a: "No. We never see your card details. Payment goes through the checkout provider. drawLapse stores subscription status, not card numbers.",
  },
  {
    q: "Is there a template library?",
    a: "No. You draw or stamp the diagram on the canvas.",
  },
] as const;

export function FAQ() {
  const [open, setOpen] = useState(0);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };

  return (
    <section className="section" id="faq">
      <div className="wrap">
        <p className="kicker">FAQ</p>
        <h2>Short answers.</h2>
        <Reveal className="faqList">
          {FAQS.map((item, index) => {
            const expanded = open === index;
            return (
              <div key={item.q} className="faqItem" data-open={expanded}>
                <button
                  type="button"
                  className="faqBtn"
                  aria-expanded={expanded}
                  onClick={() => setOpen(expanded ? -1 : index)}
                >
                  <span>{item.q}</span>
                  <span className="faqMark" aria-hidden="true">
                    {expanded ? "−" : "+"}
                  </span>
                </button>
                <div className="faqBody">
                  <p>{item.a}</p>
                </div>
              </div>
            );
          })}
        </Reveal>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      </div>
    </section>
  );
}
