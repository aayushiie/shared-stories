import { Fragment, useEffect, useRef } from "react";

// ---------- look ----------
export const PALETTE = {
  BG: "#f5e1d3", // blush paper
  INK: "#2b1233", // deep aubergine
  LIGHT: "#ffcdb8", // apricot: text over the video, pills
};

const { BG, INK, LIGHT } = PALETTE;

// text lines: position and style of each
const LINES = [
  { text: "WiHE:", pos: "left", italic: true },
  { text: "SHARED", pos: "center" },
  { text: "STORIES", pos: "right" },
];

// Captions that play over the full-screen video as you scroll.
// Wrap the word(s) to highlight in *asterisks*.
// `by`: leave it out for no pointer, "" (or " ") for just the arrow, or text for arrow + label.
const CUES = [
  { text: "Every month, *fellows* share their reflections,", by: " " },
  { text: "exploring a particular *theme*", by: " " },
  { text: "to build a *collective memory*.", by: " " },
];

const ARCH = 0.5; // 0 = plain rectangle, 1 = fully round top. Straightens out as it expands.

// ---------- scroll timeline (fractions of the pinned scroll) ----------
const PIN_EXTRA = 3.3; // pinned scroll distance, in viewport heights
const EXPAND_END = 0.36; // window is full-screen by here (same feel as before)
const CAP_START = 0.38; // captions play between these two
const CAP_END = 1;
const BOX_VW = 0.46; // starting window width (fraction of viewport width)
const BOX_CENTER_Y = 0.51; // starting window centre (fraction of viewport height)
const SCROLL_EASE = 9; // higher = snappier follow, lower = floatier
const SHADE = 0.55; // how much the video dims behind the captions

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (t) => t * t * (3 - 2 * t);

// "to build a *collective memory*." -> parts with words, highlight flag and spacing
const parseCue = (text) => {
  const chunks = text.split("*");
  const parts = [];
  let k = 0;
  chunks.forEach((chunk, i) => {
    const words = chunk.split(" ").filter(Boolean);
    if (!words.length) return;
    const prev = chunks[i - 1] ?? "";
    // a space before this part only if the text actually has one there
    const spaceBefore = parts.length > 0 && (/\s$/.test(prev) || /^\s/.test(chunk));
    parts.push({ hl: i % 2 === 1, words, start: k, spaceBefore });
    k += words.length;
  });
  return { total: k, parts };
};

const PARSED = CUES.map((c) => ({ ...c, ...parseCue(c.text) }));

export default function Hero({
  videoSrc = "/hero.mp4",
  poster,
  caption = "Women in Higher Education Fellowship",
}) {
  const sectionRef = useRef(null);
  const boxRef = useRef(null);
  const shadeRef = useRef(null);
  const clipRef = useRef(null);
  const darkInnerRef = useRef(null);
  const lightInnerRef = useRef(null);
  const captionRef = useRef(null);
  const cueRefs = useRef([]);

  useEffect(() => {
    const section = sectionRef.current;
    const box = boxRef.current;
    const shade = shadeRef.current;
    const clip = clipRef.current;
    const dark = darkInnerRef.current;
    const light = lightInnerRef.current;
    const cap = captionRef.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let raf = null;
    let last = 0;
    let cur = null; // smoothed scroll position (px into the hero)

    const readTarget = () => {
      const rect = section.getBoundingClientRect();
      const travel = Math.max(1, rect.height - window.innerHeight);
      return { s: Math.min(Math.max(-rect.top, 0), travel), travel };
    };

    const render = (s, travel) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const f = s / travel; // 0..1 through the whole pinned scroll
      const e = smooth(clamp01(s / (travel * EXPAND_END)));

      const bw0 = (vw < 700 ? 0.72 : BOX_VW) * vw;
      const bh0 = (bw0 * 9) / 16;
      const w = lerp(bw0, vw, e);
      const h = lerp(bh0, vh, e);
      const cy = lerp(vh * BOX_CENTER_Y, vh / 2, e);
      const left = (vw - w) / 2;
      const top = cy - h / 2;

      // arch: rounded top corners that straighten out as the box expands
      const r = Math.min(w * 0.5 * ARCH * (1 - e), h / 2);

      box.style.width = `${w}px`;
      box.style.height = `${h}px`;
      box.style.borderRadius = `${r}px ${r}px 0 0`;
      box.style.transform = `translate3d(${left}px, ${top}px, 0)`;

      // video dims as it fills the screen, so captions stay readable
      shade.style.opacity = String(clamp01((e - 0.25) / 0.75) * SHADE);

      // the light copy of the text only shows inside the box (same arch)
      clip.style.clipPath = `inset(${top}px ${vw - left - w}px ${vh - top - h}px ${left}px round ${r}px ${r}px 0 0)`;

      // title scrolls away at normal speed
      const t = `translate3d(0, ${-s}px, 0)`;
      dark.style.transform = t;
      light.style.transform = t;

      // caption row fades out early
      cap.style.opacity = String(1 - clamp01(f / 0.04));

      // captions: each owns a slice of the scroll; words light up through the first part of it
      const n = PARSED.length;
      const seg = (CAP_END - CAP_START) / n;
      for (let k = 0; k < n; k++) {
        const el = cueRefs.current[k];
        if (!el) continue;
        const local = (f - CAP_START - k * seg) / seg;
        const p = clamp01(local / 0.62);
        const fadeOut = k === n - 1 ? 1 : 1 - clamp01((local - 0.88) / 0.12); // last one stays
        const a = Math.min(clamp01(local / 0.1), fadeOut);
        el.style.setProperty("--p", p.toFixed(3));
        el.style.opacity = a.toFixed(3);
        el.style.visibility = a <= 0.001 ? "hidden" : "visible";
        el.style.transform = `translate3d(-50%, calc(-50% + ${((1 - a) * 24).toFixed(1)}px), 0)`;
      }
    };

    const tick = (now) => {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
      last = now;
      const { s, travel } = readTarget();
      if (cur === null || reduced) cur = s;
      else cur += (s - cur) * (1 - Math.exp(-dt * SCROLL_EASE));

      if (Math.abs(s - cur) < 0.1) {
        cur = s;
        render(cur, travel);
        raf = null;
        last = 0;
      } else {
        render(cur, travel);
        raf = requestAnimationFrame(tick);
      }
    };

    const wake = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };

    wake();
    window.addEventListener("scroll", wake, { passive: true });
    window.addEventListener("resize", wake);
    return () => {
      window.removeEventListener("scroll", wake);
      window.removeEventListener("resize", wake);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const lines = LINES.map((l) => (
    <span key={l.text} className={`hero-line ${l.pos}${l.italic ? " i" : ""}`}>
      {l.text}
    </span>
  ));

  return (
    <section
      ref={sectionRef}
      style={{ position: "relative", height: `${100 * (1 + PIN_EXTRA)}vh`, background: BG }}
    >
      <style>{`
        .hero-sticky {
          position: sticky; top: 0; height: 100vh; overflow: hidden;
          isolation: isolate; background: ${BG};
          font-family: var(--font-text, "DM Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
        }
        .hero-layer { position: absolute; inset: 0; pointer-events: none; }
        .hero-layer.dark { z-index: 1; color: ${INK}; }
        .hero-box {
          position: absolute; left: 0; top: 0; z-index: 2;
          background: #0b0b0b; overflow: hidden; will-change: transform, width, height;
        }
        .hero-box video { width: 100%; height: 100%; object-fit: cover; display: block; }
        .hero-shade { position: absolute; inset: 0; background: #000; opacity: 0; pointer-events: none; }
        .hero-layer.light {
          z-index: 3; color: ${LIGHT};
          mix-blend-mode: difference; clip-path: inset(50% 50% 50% 50%);
        }
        .hero-inner {
          position: absolute; inset: 0; padding: 0 7vw;
          display: flex; flex-direction: column; justify-content: center;
          will-change: transform;
        }
        .hero-line {
          display: block; white-space: nowrap;
          font-family: var(--font-display, "Bricolage Grotesque", "Helvetica Neue", Arial, sans-serif);
          font-weight: 700; font-size: 15vw; line-height: 0.88; letter-spacing: -0.03em;
        }
        .hero-line.i { font-stretch: 75%; } /* "WiHE:" in the narrow width */
        .hero-line.left { align-self: flex-start; }
        .hero-line.center { align-self: center; }
        .hero-line.right { align-self: flex-end; }
        .hero-title { margin: 0; font: inherit; }

        .hero-caption {
          position: absolute; z-index: 4; left: 28px; right: 28px; bottom: 22px;
          display: flex; justify-content: space-between; gap: 16px;
          font-size: 12px; letter-spacing: 0.04em; text-transform: uppercase;
          color: ${INK}; pointer-events: none;
        }

        /* ---------- scroll captions ---------- */
        .cue {
          position: absolute; z-index: 4; left: 50%; top: 50%;
          width: 90vw; max-width: 15em; text-align: center; pointer-events: none;
          font-family: var(--font-display, "Bricolage Grotesque", "Helvetica Neue", Arial, sans-serif);
          font-weight: 800; font-size: 4.6vw; line-height: 1.05; letter-spacing: -0.02em;
          color: #fff; text-shadow: 0 2px 24px rgba(0,0,0,0.35);
          visibility: hidden; opacity: 0; will-change: transform, opacity;
        }
        .cue .w {
          display: inline-block;
          opacity: clamp(0.18, calc(0.18 + (var(--p, 0) * var(--n) - var(--i)) * 0.82), 1);
        }
        .cue .hl {
          position: relative; display: inline-block; isolation: isolate; padding: 0 0.2em; margin: 0 -0.05em;
        }
        .cue .hl .w { color: ${INK}; text-shadow: none; }
        .cue .hl-bg {
          position: absolute; inset: 0.04em 0 0.02em; z-index: -1; border-radius: 0.2em;
          background: ${LIGHT}; transform-origin: left center;
          transform: scaleX(clamp(0, calc((var(--p, 0) * var(--n) - var(--s) + 0.6) * 2.2), 1));
        }
        .cue .hl-tag {
          position: absolute; left: 100%; top: 100%; margin: -0.15em 0 0 -0.2em;
          display: flex; align-items: flex-start; gap: 2px;
          opacity: clamp(0, calc((var(--p, 0) * var(--n) - var(--s) - 0.4) * 2), 1);
          animation: hero-bob 3.2s ease-in-out infinite alternate;
        }
        .cue .hl-tag svg { display: block; width: 20px; height: 20px; }
        .cue .hl-tag i {
          margin-top: 12px; padding: 2px 7px; border-radius: 4px; font-style: normal;
          font-family: var(--font-text, "DM Mono", ui-monospace, monospace);
          font-size: 11px; font-weight: 500; letter-spacing: 0.04em; line-height: 1.4;
          text-transform: uppercase; background: ${LIGHT}; color: ${INK}; text-shadow: none;
        }
        @keyframes hero-bob {
          from { transform: translate3d(0, 0, 0); }
          to { transform: translate3d(6px, -5px, 0); }
        }

        .sr-only {
          position: absolute; width: 1px; height: 1px; overflow: hidden;
          clip: rect(0 0 0 0); white-space: nowrap;
        }

        @media (max-width: 700px) {
          .hero-line { font-size: 20vw; }
          .hero-caption { left: 16px; right: 16px; font-size: 10px; }
          .cue { font-size: 9vw; }
        }
        @media (prefers-reduced-motion: reduce) { .cue .hl-tag { animation: none; } }
      `}</style>

      <div className="hero-sticky">
        <div className="hero-layer dark">
          <h1 className="hero-title hero-inner" ref={darkInnerRef} aria-label="WiHE: Shared Stories">
            {lines}
          </h1>
        </div>

        <div className="hero-box" ref={boxRef}>
          <video src={videoSrc} poster={poster} autoPlay muted loop playsInline preload="auto" />
          <div className="hero-shade" ref={shadeRef} />
        </div>

        <div className="hero-layer light" ref={clipRef} aria-hidden="true">
          <div className="hero-inner" ref={lightInnerRef}>{lines}</div>
        </div>

        {PARSED.map((cue, k) => (
          <p
            key={k}
            className="cue"
            ref={(el) => (cueRefs.current[k] = el)}
            style={{ "--n": cue.total }}
            aria-hidden="true"
          >
            {cue.parts.map((part, pi) => {
              const words = part.words.map((word, wi) => (
                <Fragment key={wi}>
                  {wi > 0 ? " " : null}
                  <span className="w" style={{ "--i": part.start + wi }}>{word}</span>
                </Fragment>
              ));
              return (
                <Fragment key={pi}>
                  {/* a real space between parts, or a "word joiner" so punctuation never wraps alone */}
                  {pi > 0 ? (part.spaceBefore ? " " : "\u2060") : null}
                  {part.hl ? (
                    <span className="hl" style={{ "--s": part.start }}>
                      <span className="hl-bg" />
                      {words}
                      {cue.by !== undefined && (
                        <span className="hl-tag">
                          <svg viewBox="0 0 20 20" aria-hidden="true">
                            <path d="M2 2 L17 8.5 L10 10.5 L8 17.5 Z" fill={LIGHT} />
                          </svg>
                          {cue.by.trim() && <i>{cue.by.trim()}</i>}
                        </span>
                      )}
                    </span>
                  ) : (
                    words
                  )}
                </Fragment>
              );
            })}
          </p>
        ))}

        <p className="sr-only">{CUES.map((c) => c.text.replace(/\*/g, "")).join(" ")}</p>

        <div className="hero-caption" ref={captionRef}>
          <span>Professors Without Borders</span>
          <span>{caption}</span>
        </div>
      </div>
    </section>
  );
}