import React, { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { PALETTE } from "./Hero";
import { TransitionLink } from "./PageTransition";

const { BG, INK } = PALETTE;

// color = the leading bar of the curtain for that page
const links = [
  { to: "/", label: "home", end: true, color: "#f7c6c7" },
  { to: "/fellows", label: "fellows", color: "#c6def1" },
];

const parseRgb = (str) => {
  const m = str.match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
  return { r, g, b, a };
};

const Navbar = () => {
  const ref = useRef(null);
  const { pathname } = useLocation();

  // decide light or dark text by looking at what is behind the nav
  useEffect(() => {
    const nav = ref.current;
    let last = "";
    let raf = null;

    const sample = () => {
      const rect = nav.getBoundingClientRect();
      const stack = document.elementsFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      let tone = "light";
      for (const el of stack) {
        if (nav.contains(el)) continue;
        const forced = el.getAttribute("data-nav-tone"); // optional manual override
        if (forced) { tone = forced; break; }
        const cs = getComputedStyle(el);
        if (parseFloat(cs.opacity) < 0.5) continue;
        const c = parseRgb(cs.backgroundColor);
        if (c && c.a > 0.5) {
          tone = (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255 < 0.5 ? "dark" : "light";
          break;
        }
      }
      if (tone !== last) {
        last = tone;
        nav.dataset.tone = tone;
      }
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(() => { raf = null; sample(); });
    };

    sample();
    const id = setInterval(sample, 150); // catches smoothed scroll animations
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      clearInterval(id);
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const isActive = (to, end) => (end ? pathname === to : pathname.startsWith(to));

  return (
    <nav ref={ref} className="site-nav" data-tone="light" aria-label="Main">
      <style>{`
        .site-nav {
          position: fixed; top: 0; left: 50%; transform: translateX(-50%);
          z-index: 1000; display: flex; gap: 32px; padding: 20px 0;
          pointer-events: none; /* only the links catch the mouse */
          font-family: var(--font-text, "DM Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
          font-size: 12px; letter-spacing: 0.08em;
          color: ${INK}; transition: color 0.35s ease;
        }
        .site-nav[data-tone="dark"] { color: ${BG}; }

        .site-nav a {
          position: relative; pointer-events: auto; padding: 6px 2px;
          color: inherit; text-decoration: none; opacity: 0.6;
          transition: opacity 0.3s ease;
        }
        .site-nav a::after {
          content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 1.5px;
          background: currentColor; transform: scaleX(0); transform-origin: right center;
          transition: transform 0.4s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .site-nav a:hover,
        .site-nav a.active { opacity: 1; }
        .site-nav a:hover::after,
        .site-nav a.active::after { transform: scaleX(1); transform-origin: left center; }
        .site-nav a:focus-visible { outline: 1px solid currentColor; outline-offset: 4px; }

        @media (max-width: 700px) {
          .site-nav { gap: 22px; font-size: 11px; padding: 16px 0; }
        }
      `}</style>

      {links.map(({ to, label, end, color }) => {
        const active = isActive(to, end);
        return (
          <TransitionLink
            key={to}
            to={to}
            color={color}
            className={active ? "active" : undefined}
            aria-current={active ? "page" : undefined}
            onClick={(e) => {
              // already on this tab: don't replay the curtain
              if (active && pathname === to) e.preventDefault();
            }}
          >
            {label}
          </TransitionLink>
        );
      })}
    </nav>
  );
};

export default Navbar;