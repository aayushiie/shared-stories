import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import submissions from "../assets/submissions.json"

// =====================================================================
// DATA
// =====================================================================

// pastel placeholders until the illustrations are done
const PASTELS = [
  "#f7c6c7", "#c9e4de", "#c6def1", "#dbcdf0", "#faedcb",
  "#f2c6de", "#cfe8d5", "#fcd5ce", "#d6e2f0", "#bee1e6",
];

// one person per entry in submissions.json; id, name, image and caption all come from there
const Person = (sub, i) => ({
  id: sub.id,
  name: sub.name,
  year: "2026",
  color: PASTELS[i % PASTELS.length],
  illustration: null, // set to an image url once the illustration is ready
  // one entry per month
  submissions: [
    {
      month: 1,
      src: sub.image,
      response: sub.caption.split("\n").filter(Boolean), // each paragraph is its own string
    },
  ],
});

export const PEOPLE = submissions.map((sub, i) => Person(sub, i));

// what the canvas needs from a person
const toItem = (p) => ({
  id: p.id,
  name: p.name,
  color: p.color,
  src: p.illustration, // null -> pastel block
  href: `#item-${p.id}`,
});

// =====================================================================
// CANVAS
// =====================================================================
const COLS = 6; // keep even so the zigzag wraps seamlessly
const ROWS = 4; // keep even
const IMG = 120; // tile width, the only number you need to change
const TILE_H = Math.round(IMG * 1.25); // 4:5 portrait, matches the illustration
const COL_STEP = Math.round(IMG * 1.9);
const ROW_STEP = Math.round(IMG * 2.3); // room for image + name + breathing space
const STAGGER = Math.round(IMG * 0.62);
const ROW_SHIFT = Math.round(IMG * 0.5);
const TOP = 40;

const BLOCK_W = COLS * COL_STEP;
const BLOCK_H = ROWS * ROW_STEP;

const PAN_EASE = 6;
const PARALLAX_EASE = 3.5;
const PARALLAX_PX = 12; // set to 0 to turn cursor parallax off
const WHEEL_SPEED = 1.4;
const WHEEL_CLAMP = 240;
const THROW = 14;
const MOVING_THRESHOLD = 2;

const clamp = (v, lim) => Math.max(-lim, Math.min(lim, v));
const mod = (n, m) => ((n % m) + m) % m;

// group index = rowParity * 2 + colParity
const GROUP_SIGNS = [0, 1, 2, 3].map((g) => ({
  sx: g >> 1 ? -1 : 1,
  sy: g & 1 ? -1 : 1,
}));

function InfiniteCanvas({ items, onSelect }) {
  const rootRef = useRef(null);
  const parallaxRef = useRef(null);
  const groupRefs = useRef([null, null, null, null]);

  const raf = useRef(null);
  const lastT = useRef(0);
  const moving = useRef(false);

  const target = useRef({ x: 0, y: 0 });
  const current = useRef({ x: 0, y: 0 });
  const pTarget = useRef({ x: 0, y: 0 });
  const pCurrent = useRef({ x: 0, y: 0 });
  const drag = useRef({ active: false, lastX: 0, lastY: 0, moved: 0, vx: 0, vy: 0 });

  const [view, setView] = useState({ w: 1200, h: 800 });

  // page-level: block back/forward swipe and page scroll
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevStyles = {
      hOver: html.style.overscrollBehavior,
      bOver: body.style.overscrollBehavior,
      hOverflow: html.style.overflow,
      bOverflow: body.style.overflow,
    };
    html.style.overscrollBehavior = "none";
    body.style.overscrollBehavior = "none";
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    return () => {
      html.style.overscrollBehavior = prevStyles.hOver;
      body.style.overscrollBehavior = prevStyles.bOver;
      html.style.overflow = prevStyles.hOverflow;
      body.style.overflow = prevStyles.bOverflow;
    };
  }, []);

  useEffect(() => {
    const update = () => setView({ w: window.innerWidth, h: window.innerHeight });
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  // ---------- animation loop ----------
  const tick = (now) => {
    const dt = lastT.current ? Math.min((now - lastT.current) / 1000, 0.05) : 1 / 60;
    lastT.current = now;

    const kPan = 1 - Math.exp(-dt * PAN_EASE);
    const kPar = 1 - Math.exp(-dt * PARALLAX_EASE);

    const c = current.current;
    const t = target.current;
    c.x += (t.x - c.x) * kPan;
    c.y += (t.y - c.y) * kPan;

    const pc = pCurrent.current;
    const pt = pTarget.current;
    pc.x += (pt.x - pc.x) * kPar;
    pc.y += (pt.y - pc.y) * kPar;

    for (let g = 0; g < 4; g++) {
      const el = groupRefs.current[g];
      if (!el) continue;
      const { sx, sy } = GROUP_SIGNS[g];
      const ox = mod(sx * c.x, BLOCK_W) - BLOCK_W;
      const oy = mod(sy * c.y, BLOCK_H) - BLOCK_H;
      el.style.transform = `translate3d(${ox.toFixed(2)}px, ${oy.toFixed(2)}px, 0)`;
    }

    if (parallaxRef.current) {
      parallaxRef.current.style.transform = `translate3d(${(pc.x * PARALLAX_PX).toFixed(2)}px, ${(
        pc.y * PARALLAX_PX
      ).toFixed(2)}px, 0)`;
    }

    const dist = Math.abs(t.x - c.x) + Math.abs(t.y - c.y);
    const isMoving = dist > MOVING_THRESHOLD || (drag.current.active && drag.current.moved > 6);
    if (isMoving !== moving.current) {
      moving.current = isMoving;
      rootRef.current?.setAttribute("data-moving", isMoving ? "true" : "false");
    }

    const settled =
      dist < 0.05 &&
      Math.abs(pt.x - pc.x) < 0.001 &&
      Math.abs(pt.y - pc.y) < 0.001 &&
      !drag.current.active;

    if (settled) {
      raf.current = null;
      lastT.current = 0;
    } else {
      raf.current = requestAnimationFrame(tick);
    }
  };

  const wake = () => {
    if (!raf.current) raf.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    wake();
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
      raf.current = null;
      lastT.current = 0;
    };
    // eslint-disable-next-line
  }, []);

  // native non-passive wheel listener
  useEffect(() => {
    const el = rootRef.current;
    const onWheel = (e) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
      target.current.x -= clamp(e.deltaX * unit, WHEEL_CLAMP) * WHEEL_SPEED;
      target.current.y -= clamp(e.deltaY * unit, WHEEL_CLAMP) * WHEEL_SPEED;
      wake();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line
  }, []);

  // pointer: drag + cursor parallax
  useEffect(() => {
    const onMove = (e) => {
      pTarget.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      pTarget.current.y = (e.clientY / window.innerHeight - 0.5) * 2;

      const d = drag.current;
      if (d.active) {
        const dx = e.clientX - d.lastX;
        const dy = e.clientY - d.lastY;
        d.moved += Math.abs(dx) + Math.abs(dy);
        d.vx = d.vx * 0.6 + dx * 0.4;
        d.vy = d.vy * 0.6 + dy * 0.4;
        target.current.x += dx;
        target.current.y += dy;
        d.lastX = e.clientX;
        d.lastY = e.clientY;
      }
      wake();
    };

    const onUp = () => {
      const d = drag.current;
      if (!d.active) return;
      d.active = false;
      target.current.x += d.vx * THROW;
      target.current.y += d.vy * THROW;
      wake();
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    // eslint-disable-next-line
  }, []);

  const onPointerDown = (e) => {
    drag.current = { active: true, lastX: e.clientX, lastY: e.clientY, moved: 0, vx: 0, vy: 0 };
    wake();
  };

  // ---------- zigzag arrangement (one block) ----------
  const tiles = useMemo(() => {
    const out = [];
    let k = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        out.push({
          r,
          c,
          item: items[k % items.length],
          left: c * COL_STEP + (r % 2 ? ROW_SHIFT : 0),
          top: TOP + r * ROW_STEP + ((c + r) % 2 ? STAGGER : 0),
        });
        k++;
      }
    }
    return out;
  }, [items]);

  const nx = Math.ceil(view.w / BLOCK_W) + 1;
  const ny = Math.ceil(view.h / BLOCK_H) + 1;

  const groups = [[], [], [], []];
  for (let by = 0; by < ny; by++) {
    for (let bx = 0; bx < nx; bx++) {
      tiles.forEach((t, i) => {
        const g = ((t.r % 2) << 1) | (t.c % 2);
        groups[g].push(
          <div
            key={`${bx}-${by}-${i}`}
            className="tile"
            style={{
              left: bx * BLOCK_W + t.left,
              top: by * BLOCK_H + t.top,
              width: IMG,
              height: TILE_H,
            }}
          >
            <a
              href={t.item.href}
              draggable={false}
              onClick={(e) => {
                e.preventDefault();
                if (drag.current.moved > 6) return;
                onSelect(t.item);
              }}
            >
              {t.item.src ? (
                <img src={t.item.src} alt={t.item.name} draggable={false} decoding="async" />
              ) : (
                <div className="ph" style={{ background: t.item.color }} />
              )}
            </a>
            <div className="label">
              <span className="name">{t.item.name}</span>
            </div>
          </div>
        );
      });
    }
  }

  return (
    <>
      <style>{`
        .grp {
          position: absolute; top: 0; left: 0; width: 0; height: 0;
          z-index: 1; pointer-events: none; will-change: transform;
        }
        .grp:has(.tile:hover) { z-index: 10; }
        .tile { position: absolute; z-index: 1; }
        .tile:hover { z-index: 10; }

        .tile a {
          display: block; width: 100%; height: 100%;
          pointer-events: auto; cursor: pointer;
          {/* border-radius: calc(var(--s) * 12px); */}
          transform: scale(1);
          transition:
            transform 0.7s cubic-bezier(0.22, 1, 0.36, 1),
            box-shadow 0.7s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .tile a:hover {
          transform: scale(1.04);
          box-shadow: 0 18px 30px -12px rgba(44,42,69,0.28);
        }
        .tile img, .tile .ph {
          width: 100%; height: 100%; object-fit: cover; display: block;
          {/* border-radius: inherit; */}
          user-select: none; -webkit-user-drag: none;
        }

        .tile .label {
          position: absolute;
          left: -24px; right: -24px; top: calc(100% + 12px);
          text-align: center;
          font-family: "Inter", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif;
          font-size: 11px; line-height: 15px; letter-spacing: 0.01em; font-weight: 500;
          color: #2c2a45;
          text-wrap: balance;
          pointer-events: none; user-select: none;
          transition: transform 0.7s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .tile a:hover + .label { transform: translateY(5px); }

        [data-moving="true"] .tile a { pointer-events: none; }
      `}</style>

      <div
        ref={rootRef}
        data-moving="false"
        onPointerDown={onPointerDown}
        style={{
          "--s": 0.5,
          position: "fixed",
          inset: 0,
          overflow: "hidden",
          background: "#fff",
          cursor: "grab",
          touchAction: "none",
          overscrollBehavior: "none",
        }}
      >
        <div ref={parallaxRef} style={{ position: "absolute", inset: 0, willChange: "transform" }}>
          {groups.map((tilesInGroup, g) => (
            <div key={g} className="grp" ref={(el) => (groupRefs.current[g] = el)}>
              {tilesInGroup}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

// =====================================================================
// PAGE TRANSITION: two bars sweep up. The pastel one leads, the ink one follows.
// =====================================================================
const TR_MS = 700;

function Curtain({ state }) {
  if (!state) return null;
  return (
    <div className={`tr tr-${state.phase}`} style={{ "--c": state.color }}>
      <style>{`
        .tr { position: fixed; inset: 0; z-index: 200; pointer-events: none; }
        .tr i { position: absolute; inset: 0; display: block; }
        .tr .tr-b { background: var(--c); }
        .tr .tr-a { background: #2c2a45; }

        .tr-cover i { animation: tr-in ${TR_MS}ms cubic-bezier(0.7, 0, 0.2, 1) both; }
        .tr-cover .tr-a { animation-delay: 140ms; }

        .tr-reveal i { animation: tr-out ${TR_MS}ms cubic-bezier(0.7, 0, 0.2, 1) both; }
        .tr-reveal .tr-b { animation-delay: 140ms; }

        @keyframes tr-in  { from { clip-path: inset(100% 0 0 0); } to { clip-path: inset(0 0 0 0); } }
        @keyframes tr-out { from { clip-path: inset(0 0 0 0); } to { clip-path: inset(0 0 100% 0); } }

        @media (prefers-reduced-motion: reduce) {
          .tr i { animation-duration: 1ms !important; animation-delay: 0ms !important; }
        }
      `}</style>
      <i className="tr-b" />
      <i className="tr-a" />
    </div>
  );
}

// =====================================================================
// INDIVIDUAL PAGE
// =====================================================================
const WIPE_MS = 950;
const WIPE_EASE = "cubic-bezier(0.55, 0, 0.2, 1)";
const clipImg = (t) => `inset(0 ${(1 - t) * 100}% 0 0)`;
const clipBar = (l, t) => `inset(0 ${(1 - l) * 100}% 0 ${t * 100}%)`;

// src = null -> pastel block. If the file is missing, it shows the expected filename.
function RevealImage({ src, alt, color, delay = 0, hint }) {
  const wrapRef = useRef(null);
  const innerRef = useRef(null);
  const imgRef = useRef(null);
  const barRef = useRef(null);
  const played = useRef(false);
  const [loaded, setLoaded] = useState(!src);
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(false);

  const reduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (imgRef.current?.complete && imgRef.current.naturalWidth) setLoaded(true);
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!loaded || !visible || played.current) return;
    played.current = true;
    const inner = innerRef.current;
    const bar = barRef.current;
    if (!inner || !bar) return;

    if (reduced) {
      inner.style.clipPath = "none";
      return;
    }

        const opts = { duration: WIPE_MS, delay, easing: WIPE_EASE, fill: "both" };

    // image: stays hidden for a while, then catches up behind the bar
    inner.animate(
      [
        { clipPath: clipImg(0) },
        { clipPath: clipImg(0.15), offset: 0.45 },
        { clipPath: clipImg(1) },
      ],
      opts
    );

    // bar: front edge races ahead (to ~75%), back edge lags (~15%), then both exit right
    bar.animate(
      [
        { clipPath: clipBar(0, 0) },
        { clipPath: clipBar(0.75, 0.15), offset: 0.45 },
        { clipPath: clipBar(1, 1) },
      ],
      opts
    );
  }, [loaded, visible, delay, reduced]);

  const showPlaceholder = !src || failed;

  return (
    <div ref={wrapRef} className="fp-media" style={{ background: color }}>
      <div
        ref={innerRef}
        className="fp-inner"
        style={{ clipPath: reduced ? "none" : clipImg(0) }}
      >
        {showPlaceholder ? (
          <div className="fp-ph" style={{ background: color }}>
            {hint && <span>{hint}</span>}
          </div>
        ) : (
          <img
            ref={imgRef}
            src={src}
            alt={alt}
            draggable={false}
            onLoad={() => setLoaded(true)}
            onError={() => {
              setFailed(true);
              setLoaded(true);
            }}
          />
        )}
      </div>
      <div ref={barRef} className="fp-bar" style={{ clipPath: "inset(0 0 0 100%)" }} />
    </div>
  );
}

// The feeling: a quiet beginning. A soft glow in the fellow's colour breathes behind
// the page, a single thread runs down the middle linking each month, and the thread
// ends in a dashed circle for the month that hasn't happened yet.
export default function FellowPage({
  person,
  onClose,
  sectionLabel = "Fellows",
  brand = "The Fellowship",
}) {
  const closeRef = useRef(null);

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fp-root"
      role="dialog"
      aria-modal="true"
      aria-label={person.name}
      style={{ "--tint": person.color }}
    >
      <style>{`
        .fp-root {
          --ink: #2c2a45;
          --muted: #7a7690;
          --deep: color-mix(in srgb, var(--tint) 35%, #2c2a45);

          position: fixed; inset: 0; z-index: 100;
          background: #fff; color: var(--ink);
          overflow-y: auto; overscroll-behavior: contain;
          font-family: "Inter", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif;
          font-size: 14px; line-height: 1.6;
          animation: fp-in 0.3s ease-out both;
        }
        @keyframes fp-in { from { opacity: 0; } to { opacity: 1; } }

        .fp-nav {
          position: sticky; top: 0; z-index: 5; height: 60px;
          display: flex; align-items: center; justify-content: space-between;
          padding: 0 40px; background: #fff;
          font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; font-weight: 500;
        }
        .fp-nav .yr { color: var(--muted); }

        .fp-wrap {
          position: relative; z-index: 1;
          max-width: 1040px; margin: 0 auto; padding: 0 40px 140px;
        }

        /* breadcrumb + close sit below the navbar */
        .fp-sub {
          display: flex; align-items: center; justify-content: space-between;
          padding: 36px 0 72px;
        }
        .fp-crumb { display: flex; align-items: center; gap: 14px; min-width: 0; font-size: 13px; }
        .fp-crumb button {
          all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 8px;
          color: var(--muted); transition: color 0.3s ease;
        }
        .fp-crumb button .arr { display: inline-block; transition: transform 0.4s cubic-bezier(0.22,1,0.36,1); }
        .fp-crumb button:hover { color: var(--ink); }
        .fp-crumb button:hover .arr { transform: translateX(-5px); }
        .fp-crumb button:focus-visible { outline: 1px solid var(--ink); outline-offset: 4px; }
        .fp-crumb .sep { color: var(--muted); opacity: 0.6; }
        .fp-crumb .current {
          font-weight: 500;
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }

        /* [ x ] : brackets open up, the x turns. no underline */
        .fp-close {
          all: unset; cursor: pointer; flex: none;
          display: inline-flex; align-items: center; gap: 8px;
          padding: 6px 4px; font-family: inherit; font-size: 14px;
          color: var(--ink);
        }
        .fp-close .br { display: inline-block; transition: transform 0.45s cubic-bezier(0.22,1,0.36,1); }
        .fp-close .x  { display: inline-block; transition: transform 0.55s cubic-bezier(0.22,1,0.36,1); }
        .fp-close:hover .br.l { transform: translateX(-7px); }
        .fp-close:hover .br.r { transform: translateX(7px); }
        .fp-close:hover .x { transform: rotate(180deg) scale(1.15); }
        .fp-close:focus-visible { outline: 1px solid var(--ink); outline-offset: 4px; }

        .fp-chap { padding-bottom: 140px; }
        .fp-chap:last-child { padding-bottom: 0; }

        .fp-row { display: grid; grid-template-columns: 1fr 1fr; column-gap: 120px; }
        .fp-row.top { align-items: start; }
        .fp-row.bottom { align-items: end; }

        .fp-figure { width: 100%; max-width: 340px; justify-self: end; }
        .fp-row.rev .fp-figure { grid-column: 2; grid-row: 1; justify-self: start; }
        .fp-row.rev .fp-text   { grid-column: 1; grid-row: 1; justify-self: end; }
        .fp-text { max-width: 320px; justify-self: start; width: 100%; }

        /* no shadow here */
        .fp-media {
          position: relative; width: 100%; aspect-ratio: 4 / 5;
          overflow: hidden; 
          {/* border-radius: 6px; */}
        }
        .fp-inner { position: absolute; inset: 0; }
        .fp-inner img { width: 100%; height: 100%; object-fit: cover; display: block; user-select: none; }
        .fp-ph { width: 100%; height: 100%; display: grid; place-items: end start; padding: 16px; }
        .fp-ph span { font-size: 10px; letter-spacing: 0.04em; color: color-mix(in srgb, var(--deep) 70%, transparent); }
        .fp-bar { position: absolute; inset: 0; background: var(--deep); pointer-events: none; }

        .fp-kicker { font-size: 11px; letter-spacing: 0.16em; text-transform: uppercase; color: var(--muted); margin-bottom: 14px; }
        .fp-name {
          margin: 0 0 36px;
          font-weight: 500; font-size: clamp(30px, 4vw, 46px); line-height: 1.08; letter-spacing: -0.025em;
        }
        .fp-label { color: var(--muted); font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; }
        .fp-value { font-size: 15px; margin-top: 2px; font-weight: 500; }

        .fp-resp p { margin: 0 0 16px; font-size: 16px; line-height: 1.6; }
        .fp-resp p:last-child { margin-bottom: 0; }
        .fp-resp .fp-label { margin-bottom: 18px; display: block; }

        @media (max-width: 820px) {
          .fp-nav { padding: 0 20px; }
          .fp-wrap { padding: 0 22px 100px; }
          .fp-sub { padding: 24px 0 40px; }
          .fp-row, .fp-row.rev { grid-template-columns: 1fr; row-gap: 28px; }
          .fp-row .fp-figure, .fp-row.rev .fp-figure,
          .fp-row .fp-text, .fp-row.rev .fp-text { grid-column: 1; grid-row: auto; justify-self: start; }
          .fp-chap { padding-bottom: 90px; }
        }
      `}</style>

      <header className="fp-nav">
        {/* <span>{brand}</span>
        <span className="yr">{person.year}</span> */}
      </header>

      <div className="fp-wrap">
        <div className="fp-sub">
          <nav className="fp-crumb" aria-label="Breadcrumb">
            <button type="button" onClick={onClose}>
              <span className="arr">←</span>
              {sectionLabel}
            </button>
            <span className="sep">/</span>
            <span className="current" aria-current="page">{person.name}</span>
          </nav>
          <button ref={closeRef} type="button" className="fp-close" onClick={onClose} aria-label="Close">
            <span className="br l">[</span>
            <span className="x">x</span>
            <span className="br r">]</span>
          </button>
        </div>

        {/* illustration, text aligned to the TOP */}
        <section className="fp-chap">
          <div className="fp-row top">
            <div className="fp-figure">
              <RevealImage
                src={person.illustration}
                alt={`Illustration of ${person.name}`}
                color={person.color}
                delay={650}
                hint="illustration coming soon"
              />
            </div>
            <div className="fp-text">
              <div className="fp-kicker">Fellow</div>
              <h1 className="fp-name">{person.name}</h1>
              <div className="fp-label">Fellowship year</div>
              <div className="fp-value">{person.year}</div>
            </div>
          </div>
        </section>

        {/* monthly submissions, text aligned to the BOTTOM */}
        {person.submissions.map((s) => (
          <section className="fp-chap" key={s.month}>
            <div className="fp-row bottom rev">
              <div className="fp-figure">
                <RevealImage
                  src={s.src}
                  alt={`${person.name}, month ${s.month} submission`}
                  color={person.color}
                  hint={s.src.split("/").pop()}
                />
              </div>
              <div className="fp-text fp-resp">
                <span className="fp-label">Month {s.month}</span>
                {s.response.map((p, k) => (
                  <p key={k}>{p}</p>
                ))}
              </div>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

// =====================================================================
// WIRING: canvas underneath, page on top, URL like /fellows/86686
// =====================================================================
const numericId = (id) => {
  const n = Number(id);
  if (Number.isFinite(n)) return n;
  return [...String(id)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 1000003, 7);
};

export const fellowUid = (p) => p.uid ?? ((numericId(p.id) * 48271 + 12345) % 90000) + 10000;

export function FellowsWithPages({
  people = PEOPLE,
  sectionLabel = "Fellows",
  basePath = "/fellows",
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const params = useParams();
  const activeUid = params["*"] || null;

  const [curtain, setCurtain] = useState(null);
  const busy = useRef(false);
  const timers = useRef([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const items = useMemo(() => people.map(toItem), [people]);

  const person = useMemo(
    () => (activeUid ? people.find((p) => String(fellowUid(p)) === activeUid) : null),
    [people, activeUid]
  );

  useEffect(() => {
    if (activeUid && !person) navigate(basePath, { replace: true });
  }, [activeUid, person, navigate, basePath]);

  // cover the screen, swap the route underneath, then lift the curtain
  const withCurtain = useCallback((color, go) => {
    if (busy.current) return;
    busy.current = true;
    setCurtain({ phase: "cover", color });
    timers.current.push(
      setTimeout(() => {
        go();
        setCurtain({ phase: "reveal", color });
        timers.current.push(
          setTimeout(() => {
            setCurtain(null);
            busy.current = false;
          }, TR_MS + 160)
        );
      }, TR_MS + 160)
    );
  }, []);

  const open = (item) => {
    const p = people.find((x) => String(x.id) === String(item.id));
    if (!p) return;
    withCurtain(p.color, () =>
      navigate(`${basePath}/${fellowUid(p)}`, { state: { fromCanvas: true } })
    );
  };

  const close = useCallback(() => {
    withCurtain(person?.color || "#fff", () => {
      if (location.state?.fromCanvas) navigate(-1);
      else navigate(basePath, { replace: true });
    });
  }, [withCurtain, person, location.state, navigate, basePath]);

  return (
    <>
      <InfiniteCanvas items={items} onSelect={open} />
      {person && (
        <FellowPage key={person.id} person={person} onClose={close} sectionLabel={sectionLabel} />
      )}
      <Curtain state={curtain} />
    </>
  );
}