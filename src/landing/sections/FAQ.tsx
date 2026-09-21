import { useState } from "react";
import { Reveal } from "../reveal";

const FAQS = [
  {
    q: "Is my work stored on your servers?",
    a: "No. Autosave uses IndexedDB in this browser. You can also save and open JSON files on disk. Nothing is uploaded.",
  },
  {
    q: "Do I need an account?",
    a: "No — including for Pro. Purchase issues a licence key. The app checks the signature on this machine. There is no login.",
  },
  {
    q: "What happens to my drawings if I stop paying?",
    a: "They stay on your machine. The app still opens local JSON. Video export returns to Free limits: 720p, 4 seconds, watermarked.",
  },
  {
    q: "Is this Excalidraw?",
    a: "No. The canvas engine is custom. The only Excalidraw-related dependency is the laser-pointer library for the fading red trail.",
  },
  {
    q: "What does “replay” mean?",
    a: "A looping video of the live diagram — particles, stamps, and logos still in motion. It is not a recording of your drawing strokes, and it is not hosted video.",
  },
  {
    q: "Can I use exported videos commercially?",
    a: "Yes. The file is yours. Page exports still include the Techlapse footer. Free video carries a watermark; Pro does not.",
  },
  {
    q: "Does it work offline?",
    a: "Yes, after the app has loaded. Drawing, live motion, save, and video encode all run in the browser. The licence check does not need the network.",
  },
  {
    q: "Is there collaboration?",
    a: "No. Not planned for 1.x.",
  },
  {
    q: "Do I need the network to use Pro?",
    a: "No. The key is validated offline against a signed payload. The app does not phone home to stay unlocked.",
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
