import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useHref, useNavigate } from "react-router-dom";

const TR_MS = 700;        // one sweep
const GAP = 160;          // stagger between the two bars
const INTRO_MIN = 500;    // the curtain stays down at least this long on first load
const INTRO_MAX = 2500;   // ...and never waits longer than this, even if a video or font is slow

const Ctx = createContext(null);
export const useTransition = () => useContext(Ctx);

function Curtain({ state, ink }) {
  if (!state) return null;
  return (
    <div className={`tr tr-${state.phase}`} style={{ "--c": state.color, "--ink": ink }}>
      <style>{`
        .tr { position: fixed; inset: 0; z-index: 9999; pointer-events: all; }
        .tr i { position: absolute; inset: 0; display: block; }
        .tr .tr-b { background: var(--c); }
        .tr .tr-a { background: var(--ink); }

        /* first load: already fully covering, no animation */
        .tr-hold i { clip-path: inset(0 0 0 0); }

        .tr-cover i  { animation: tr-in  ${TR_MS}ms cubic-bezier(0.7, 0, 0.2, 1) both; }
        .tr-cover .tr-a { animation-delay: ${GAP - 20}ms; }

        .tr-reveal i { animation: tr-out ${TR_MS}ms cubic-bezier(0.7, 0, 0.2, 1) both; }
        .tr-reveal .tr-b { animation-delay: ${GAP - 20}ms; }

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

export function TransitionProvider({
  children,
  ink = "#2c2a45",          // the second, darker bar
  defaultColor = "#f7c6c7", // leading bar colour when a page doesn't pass one
  intro = true,             // play the curtain on the first load
  introColor,               // leading bar colour on first load (defaults to defaultColor)
}) {
  const navigate = useNavigate();
  // start already covered, so the page never flashes before the curtain lifts
  const [curtain, setCurtain] = useState(
    intro ? { phase: "hold", color: introColor || defaultColor } : null
  );
  const busy = useRef(intro);
  const timers = useRef([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // first load: wait until the page is ready, then lift the curtain
  useEffect(() => {
    if (!intro) return;
    let cancelled = false;
    const color = introColor || defaultColor;
    const t0 = performance.now();
    const ids = [];

    const loaded = new Promise((res) => {
      if (document.readyState === "complete") res();
      else window.addEventListener("load", res, { once: true });
    });
    const fonts = document.fonts?.ready ?? Promise.resolve();
    const cap = new Promise((res) => ids.push(setTimeout(res, INTRO_MAX)));

    Promise.race([Promise.all([loaded, fonts]), cap]).then(() => {
      if (cancelled) return;
      const wait = Math.max(0, INTRO_MIN - (performance.now() - t0));
      ids.push(
        setTimeout(() => {
          if (cancelled) return;
          setCurtain({ phase: "reveal", color });
          ids.push(
            setTimeout(() => {
              if (cancelled) return;
              setCurtain(null);
              busy.current = false;
            }, TR_MS + GAP)
          );
        }, wait)
      );
    });

    return () => {
      cancelled = true;
      ids.forEach(clearTimeout);
    };
    // eslint-disable-next-line
  }, []);

  // run(color, action): cover the screen, do the action, lift the curtain
  const run = useCallback(
    (color, action) => {
      if (busy.current) return;
      busy.current = true;
      const c = color || defaultColor;
      setCurtain({ phase: "cover", color: c });

      timers.current.push(
        setTimeout(() => {
          action();
          window.scrollTo(0, 0);
          setCurtain({ phase: "reveal", color: c });

          timers.current.push(
            setTimeout(() => {
              setCurtain(null);
              busy.current = false;
            }, TR_MS + GAP)
          );
        }, TR_MS + GAP)
      );
    },
    [defaultColor]
  );

  // go("/about") or go(-1), with optional { color, replace, state }
  const go = useCallback(
    (to, { color, replace, state } = {}) =>
      run(color, () => (typeof to === "number" ? navigate(to) : navigate(to, { replace, state }))),
    [run, navigate]
  );

  return (
    <Ctx.Provider value={{ run, go }}>
      {children}
      <Curtain state={curtain} ink={ink} />
    </Ctx.Provider>
  );
}

// drop-in replacement for <Link>. Ctrl/Cmd-click and target="_blank" still behave normally.
export function TransitionLink({ to, color, replace, state, onClick, children, ...rest }) {
  const { go } = useTransition();
  const href = useHref(to);

  const handle = (e) => {
    onClick?.(e);
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey || e.ctrlKey || e.shiftKey || e.altKey ||
      rest.target === "_blank"
    ) return;
    e.preventDefault();
    go(to, { color, replace, state });
  };

  return (
    <a href={href} onClick={handle} {...rest}>
      {children}
    </a>
  );
}