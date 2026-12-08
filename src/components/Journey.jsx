import { Fragment, useCallback, useEffect, useRef } from "react";
import { PALETTE } from "./Hero";
import submissions from "../assets/submissions.json";
import Footer from "./Footer";

const { BG, INK, LIGHT } = PALETTE;
const ACCENT = "#2b1233";
const HI = "#7a5c9e"; // dusty plum-purple, much quieter than before

export const MONTHS = [
    { id: 1, label: "Month 1", theme: "For the first month, we asked everyone to look back at one object that carries a piece of their career's beginning. It could be their first paycheck stub, lab coat, ID badge, a note they put on their desk, or anything else that reminds them of their day one.", submissions: submissions },
    { id: 2, label: "Month 2", theme: "For the second month, we invited everyone to reflect on personal branding and explore the parts of their professional identity that went beyond a job title or designation. It represents a part of their professional self that might not make it onto their CV. It reflects how they approached their work and what makes their professional journey uniquely theirs.", submissions: [] },
];

// scribble drawn in a 1200 x 800 box
const SCRIBBLE =
    "M -60 120 C 160 40 420 90 360 230 C 300 370 110 330 170 210 C 230 90 560 140 640 330 C 720 520 560 700 450 600 C 340 500 520 360 700 400 C 880 440 960 640 1100 560 C 1200 500 1180 330 1060 290 C 940 250 880 400 1000 520 C 1080 600 1190 640 1290 740";

const EASE = 8; // how smoothly the scribble chases your scroll
const RAIL_EASE = 10; // how smoothly the gallery chases your scroll

// panel colours in the gallery, repeated in order
const TONES = [
    { bg: INK, fg: BG, tone: "dark" },
    { bg: LIGHT, fg: INK, tone: "light" },
    { bg: ACCENT, fg: BG, tone: "dark" },
];

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const pad = (n) => String(n).padStart(2, "0");
const reduced = () =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// runs `step(dt)` every frame while it returns true. Wakes on scroll/resize, returns a manual wake().
function useFrameLoop(step) {
    const ref = useRef(step);
    ref.current = step;
    const wakeRef = useRef(() => {});
    useEffect(() => {
        let raf = null;
        let last = 0;
        const tick = (now) => {
            const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
            last = now;
            if (ref.current(dt)) raf = requestAnimationFrame(tick);
            else { raf = null; last = 0; }
        };
        const wake = () => { if (!raf) raf = requestAnimationFrame(tick); };
        wakeRef.current = wake;
        wake();
        window.addEventListener("scroll", wake, { passive: true });
        window.addEventListener("resize", wake);
        return () => {
            window.removeEventListener("scroll", wake);
            window.removeEventListener("resize", wake);
            if (raf) cancelAnimationFrame(raf);
        };
    }, []);
    return useCallback(() => wakeRef.current(), []);
}



// ---------------------------------------------------------------
// 1) MONTH INTRO: pinned stage. A marker scribbles across while the
//    theme text lights up word by word underneath it.
// ---------------------------------------------------------------
export function MonthIntro({ month, mirror = false }) {
    const sectionRef = useRef(null);
    const stageRef = useRef(null);
    const penRef = useRef(null);
    const len = useRef(0);
    const cur = useRef(null);
    const words = month.theme.split(/\s+/);
    const gid = `mi-grad-${month.id}`;

    useEffect(() => {
        const L = penRef.current.getTotalLength();
        penRef.current.style.strokeDasharray = `${L}`;
        penRef.current.style.strokeDashoffset = `${L}`;
        len.current = L;
    }, []);

    useFrameLoop((dt) => {
        const L = len.current;
        const sec = sectionRef.current;
        const stage = stageRef.current;
        const pen = penRef.current;
        if (!L || !sec || !stage || !pen) return false;

        const vh = window.innerHeight;
        const rect = sec.getBoundingClientRect();
        // starts drawing a little before the stage pins, finishes as it lets go
        const target = clamp01((vh * 0.6 - rect.top) / (vh * 0.6 + rect.height - vh));
        if (cur.current === null || reduced()) cur.current = target;
        else cur.current += (target - cur.current) * (1 - Math.exp(-dt * EASE));

        const p = cur.current;
        const d = clamp01(p / 0.92);
        stage.style.setProperty("--p", p.toFixed(4));
        pen.style.strokeDashoffset = (L * (1 - d)).toFixed(1);
        pen.style.opacity = d < 0.002 ? "0" : "1";

        return Math.abs(target - cur.current) > 0.0004;
    });

    return (
        <section
            ref={sectionRef}
            className={`mi${mirror ? " mirror" : ""}`}
            aria-label={`${month.label}: ${month.theme}`}
        >
            <div ref={stageRef} className="mi-stage">
                <div className="mi-top">
                    <span>(Theme)</span>
                    <span>{month.label}</span>
                </div>

                <h2 className="mi-label">{month.label}</h2>

                <p className="mi-theme">
                    {words.map((w, i) => (
                        <span key={i} className="w" style={{ "--w": ((i / words.length) * 0.8).toFixed(3) }}>
                            {w}{" "}
                        </span>
                    ))}
                </p>

                <span className="mi-cue">Keep scrolling ↓</span>

                <svg className="mi-svg" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
        <linearGradient id={gid} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1200" y2="800">
            <stop offset="0" stopColor="#5b4a70" />
            <stop offset="0.6" stopColor={HI} />
            <stop offset="1" stopColor="#9a84b8" />
        </linearGradient>
    </defs>
    <path
        ref={penRef}
        d={SCRIBBLE}
        fill="none"
        stroke={`url(#${gid})`}
        strokeOpacity="0.34"
        strokeWidth="26"
        strokeLinecap="round"
        strokeLinejoin="round"
    />
</svg>
            </div>
        </section>
    );
}

// ---------------------------------------------------------------
// 2) THE GALLERY: pinned, scrolls sideways through that month's submissions
// ---------------------------------------------------------------
export function SubmissionRail({ month }) {
    const sectionRef = useRef(null);
    const stickyRef = useRef(null);
    const trackRef = useRef(null);
    const counterRef = useRef(null);
    const cur = useRef(null);
    const lastIdx = useRef(-1);

    const subs = month.submissions;
    const n = subs.length;

    useFrameLoop((dt) => {
        const section = sectionRef.current;
        const track = trackRef.current;
        const sticky = stickyRef.current;
        if (!section || !track || !sticky) return false;

        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const rect = section.getBoundingClientRect();
        const travel = Math.max(1, rect.height - vh);
        const target = clamp01(-rect.top / travel);
        if (cur.current === null || reduced()) cur.current = target;
        else cur.current += (target - cur.current) * (1 - Math.exp(-dt * RAIL_EASE));

        const rp = cur.current;
        track.style.transform = `translate3d(${(-rp * (n - 1) * vw).toFixed(1)}px, 0, 0)`;
        sticky.style.setProperty("--rp", rp.toFixed(4)); // drives the progress line and the ghost drift

        const idx = Math.round(rp * (n - 1));
        if (idx !== lastIdx.current) {
            lastIdx.current = idx;
            sticky.dataset.tone = TONES[idx % TONES.length].tone;
            if (counterRef.current) counterRef.current.textContent = `${pad(idx + 1)} / ${pad(n)}`;
        }

        return Math.abs(target - cur.current) > 0.0003;
    });

    // nothing submitted yet: leave it blank
    if (n === 0) return null;

    return (
        <section
            ref={sectionRef}
            className="rail"
            style={{ height: `calc(${Math.max(n - 1, 0) * 100}vw + 100vh)` }}
            aria-label={`${month.label} submissions`}
        >
            <div ref={stickyRef} className="rail-sticky" data-tone="dark">
                <div ref={trackRef} className="rail-track" style={{ width: `${n * 100}vw` }}>
                    {subs.map((s, i) => {
                        const t = TONES[i % TONES.length];
                        return (
                            <article key={s.id} className="rail-panel" style={{ "--bg": t.bg, "--fg": t.fg }}>
                                <div className="ghost" aria-hidden="true">{`${s.name} · `.repeat(8)}</div>
                                <div className="panel-body">
                                    <img
                                        className="photo"
                                        src={s.image}
                                        alt=""
                                        loading="lazy"
                                        decoding="async"
                                        draggable={false}
                                    />
                                    <div className="copy">
                                        <p
                                            className="caption"
                                            data-len={s.caption.length > 450 ? "long" : s.caption.length > 200 ? "mid" : "short"}
                                        >
                                            {s.caption}
                                        </p>
                                        <p className="by">{s.name}</p>
                                    </div>
                                </div>
                            </article>
                        );
                    })}
                </div>

                <div className="rail-hud">
                    <div className="rail-bar"><i /></div>
                    <div className="rail-meta">
                        <span ref={counterRef}>{`01 / ${pad(n)}`}</span>
                    </div>
                </div>
            </div>
        </section>
    );
}

// ---------------------------------------------------------------
// ALL MONTHS: intro, gallery, intro, gallery...
// ---------------------------------------------------------------
export default function Journey({ months = MONTHS }) {
    return (
        <div className="journey">
            <style>{`
        .journey { background: ${BG}; color: ${INK}; }
        .journey * { box-sizing: border-box; }

        

        /* ---------- month intro ---------- */
        {/* .mi { position: relative; height: 280vh; background: ${BG}; color: ${INK}; } */}
        .mi-stage { position: sticky; top: 0; height: 100vh; height: 100svh; overflow: hidden; --p: 0; }
        .mi-svg {
          position: absolute; inset: 0; width: 100%; height: 100%;
          mix-blend-mode: multiply; pointer-events: none; z-index: 3;
        }
        .mirror .mi-svg { transform: scaleX(-1); }

        .mi-top {
          position: absolute; left: 0; right: 0; top: 0;
          font-family: var(--font-text, "DM Mono", ui-monospace, monospace);
          font-size: 11px; letter-spacing: .12em; text-transform: uppercase;
          display: flex; justify-content: space-between; gap: 16px;
          padding: 16px 4vw 14px;
          border-bottom: 1px solid color-mix(in srgb, currentColor 30%, transparent);
        }
        {/* .mi-label {
          position: absolute; left: 4vw; top: 11vh; margin: 0; white-space: nowrap;
          font-family: var(--font-display, "Bricolage Grotesque", "Helvetica Neue", Arial, sans-serif);
          font-weight: 800; font-size: clamp(64px, 15vw, 260px); line-height: .82;
          letter-spacing: -.045em; text-transform: uppercase; color: ${ACCENT};
          transform: translate3d(calc(var(--p, 0) * -5vw), 0, 0);
        } */}
        {/* .mi-theme {
          position: absolute; left: 18vw; bottom: 9vh; margin: 0; width: min(60vw, 34em);
          font-family: var(--font-display, "Bricolage Grotesque", "Helvetica Neue", Arial, sans-serif);
          font-weight: 500; font-size: clamp(18px, 2.2vw, 34px); line-height: 1.22;
          letter-spacing: -.015em; text-wrap: pretty;
        }
        .w {
          --k: clamp(0, calc((var(--p, 0) - 0.04 - var(--w, 0)) * 12), 1);
          opacity: calc(0.13 + var(--k) * 0.87);
        }
        .mi-cue {
          position: absolute; left: 4vw; bottom: 3.5vh;
          font-family: var(--font-text, "DM Mono", ui-monospace, monospace);
          font-size: 11px; letter-spacing: .12em; text-transform: uppercase;
          opacity: clamp(0, calc(1 - var(--p, 0) * 14), 1);
        } */}

        .mi { position: relative; height: 240vh; background: ${BG}; color: ${INK}; }

.mi-label {
  position: absolute; left: 4vw; top: 12vh; margin: 0; white-space: nowrap;
  font-family: var(--font-display, "Bricolage Grotesque", "Helvetica Neue", Arial, sans-serif);
  font-weight: 700; font-size: clamp(48px, 9vw, 150px); line-height: .85;
  letter-spacing: -.04em; text-transform: uppercase; color: ${ACCENT};
  transform: translate3d(calc(var(--p, 0) * -3vw), 0, 0);
}
.mi-theme {
  position: absolute; left: 18vw; bottom: 10vh; margin: 0; width: min(52vw, 30em);
  font-family: var(--font-display, "Bricolage Grotesque", "Helvetica Neue", Arial, sans-serif);
  font-weight: 500; font-size: clamp(17px, 1.7vw, 26px); line-height: 1.35;
  letter-spacing: -.01em; text-wrap: pretty;
}
.w {
  --k: clamp(0, calc((var(--p, 0) - 0.04 - var(--w, 0)) * 10), 1);
  opacity: calc(0.2 + var(--k) * 0.8);
}
.mi-cue {
  position: absolute; left: 4vw; bottom: 3.5vh; opacity: .6;
  font-family: var(--font-text, "DM Mono", ui-monospace, monospace);
  font-size: 11px; letter-spacing: .12em; text-transform: uppercase;
  opacity: clamp(0, calc(.6 - var(--p, 0) * 8), .6);
}

        /* ---------- the gallery ---------- */
        .rail { position: relative; }
        .rail-sticky { position: sticky; top: 0; height: 100vh; overflow: hidden; --rp: 0; }
        .rail-track { display: flex; height: 100%; will-change: transform; }
        .rail-panel {
          position: relative; flex: none; width: 100vw; height: 100%; overflow: hidden;
          background: var(--bg); color: var(--fg);
        }
        .ghost {
          position: absolute; left: -12vw; top: 50%; white-space: nowrap; pointer-events: none;
          font-family: var(--font-display, "Bricolage Grotesque", "Helvetica Neue", Arial, sans-serif);
          font-weight: 800; font-size: 30vh; line-height: 1; letter-spacing: -0.03em; text-transform: uppercase;
          color: transparent; -webkit-text-stroke: 1.5px currentColor; opacity: 0.22;
          transform: translate3d(calc(var(--rp, 0) * -16vw), -50%, 0);
        }

        /* image left, caption right, both sharing the same bottom edge */
        .panel-body {
          position: relative; height: 100%; padding: 0 8vw;
          display: grid; grid-template-columns: auto minmax(0, 26em);
          align-content: center; align-items: end; justify-content: center;
          column-gap: 7vw;
        }
        .photo {
          display: block; height: min(62vh, 50vw); width: auto; max-width: 38vw;
          object-fit: contain; object-position: left bottom; border-radius: 2px;
          background: rgba(0, 0, 0, 0.15); user-select: none;
        }
        .copy { padding-bottom: 2px; }
        .caption {
          margin: 0 0 1.8em; white-space: pre-line;
          font-family: var(--font-display, "Bricolage Grotesque", "Helvetica Neue", Arial, sans-serif);
          font-weight: 500; font-size: clamp(20px, 2vw, 30px); line-height: 1.3;
          letter-spacing: -0.015em; text-wrap: pretty;
        }
        .caption[data-len="mid"]  { font-size: clamp(16px, 1.5vw, 22px); line-height: 1.4; }
        .caption[data-len="long"] { font-size: clamp(14px, 1.2vw, 17px); line-height: 1.5; letter-spacing: 0; }
        .by {
          margin: 0; padding-top: 14px; width: 100%;
          border-top: 1px solid color-mix(in srgb, currentColor 35%, transparent);
          font-family: var(--font-text, "DM Mono", ui-monospace, monospace);
          font-size: 12px; letter-spacing: 0.12em; text-transform: uppercase; opacity: 0.85;
        }

        .rail-hud {
          position: absolute; left: 0; right: 0; top: 0; padding: 22px 28px 0; pointer-events: none;
          color: ${BG}; transition: color 0.3s ease;
        }
        .rail-sticky[data-tone="light"] .rail-hud { color: ${INK}; }
        .rail-bar { height: 3px; position: relative; overflow: hidden; background: color-mix(in srgb, currentColor 25%, transparent); }
        .rail-bar i {
          position: absolute; inset: 0; background: currentColor; transform-origin: left center;
          transform: scaleX(var(--rp, 0));
        }
        .rail-meta {
          display: flex; justify-content: space-between; gap: 16px; margin-top: 12px;
          font-family: var(--font-text, "DM Mono", ui-monospace, monospace);
          font-size: 12px; letter-spacing: 0.06em; text-transform: uppercase;
        }

        /* ---------- mobile ---------- */
        @media (max-width: 800px) {
          .mi-top span:nth-child(3) { display: none; }
          {/* .mi-label { font-size: 17vw; top: 10vh; } */}
          .mi-label { font-size: 13vw; top: 11vh; }
          .mi-theme { left: 6vw; width: 88vw; bottom: 8vh; font-size: 16px; line-height: 1.3; }

          .panel-body {
            grid-template-columns: minmax(0, 1fr); align-content: center; justify-items: start;
            row-gap: 20px; padding: 0 7vw;
          }
          .photo { height: min(38vh, 80vw); max-width: 100%; }
          .caption { font-size: clamp(17px, 4.6vw, 22px); margin-bottom: 1em; }
          .caption[data-len="mid"]  { font-size: clamp(14px, 3.8vw, 17px); }
          .caption[data-len="long"] { font-size: clamp(12px, 3.2vw, 14px); }
          .rail-hud { padding: 16px 16px 0; }
        }
      `}</style>


            {months.map((m, i) => (
                <Fragment key={m.id}>
                    <MonthIntro month={m} mirror={i % 2 === 1} />
                    <SubmissionRail month={m} />
                </Fragment>
            ))}
            <Footer />
        </div>
    );
}