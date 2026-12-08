import { PALETTE } from "./Hero";

const { BG, INK } = PALETTE;

// edit these freely
const TITLE = "Shared Stories";
const LINES = ["Women in Higher Education Fellowship", "A Professors Without Borders initiative"];

export default function Footer() {
  return (
    <footer className="ft">
      <style>{`
        .ft {
          background: ${INK}; color: ${BG};
          padding: clamp(48px, 8vw, 96px) 8vw clamp(32px, 5vw, 56px);
          font-family: var(--font-text, "DM Mono", ui-monospace, monospace);
          font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; line-height: 1.8;
        }
        .ft-title {
          margin: 0 0 1.2em;
          font-family: var(--font-display, "Bricolage Grotesque", "Helvetica Neue", Arial, sans-serif);
          font-weight: 800; font-size: clamp(32px, 6vw, 72px); line-height: 0.9;
          letter-spacing: -0.03em;
        }
        .ft p { margin: 0; opacity: 0.8; }
        .ft .ft-title { opacity: 1; }
        .ft-bottom {
          display: flex; justify-content: space-between; gap: 16px; flex-wrap: wrap;
          margin-top: 48px; padding-top: 16px;
          border-top: 1px solid color-mix(in srgb, currentColor 30%, transparent);
          opacity: 0.6;
        }
        .ft-bottom a {
  position: relative;
  color: inherit;
  text-decoration: none;
  padding-bottom: 2px;
  transition: opacity 0.3s ease;
}
.ft-bottom a::after {
  content: "";
  position: absolute; left: 0; right: 0; bottom: 0; height: 1px;
  background: currentColor;
  transform: scaleX(1); transform-origin: right center;
  transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);
}
.ft-bottom a:hover::after { transform: scaleX(0); transform-origin: left center; }
.ft-bottom a:focus-visible { outline: 1px solid currentColor; outline-offset: 4px; }
      `}</style>
      <p className="ft-title">{TITLE}</p>
      {LINES.map((l) => <p key={l}>{l}</p>)}
      <div className="ft-bottom">
        <span>© 2026</span>
        <a href="https://prowibo.org/women-in-higher-education-fellowship/" target="_blank">ProWiBo: WiHE</a>
      </div>
    </footer>
  );
}