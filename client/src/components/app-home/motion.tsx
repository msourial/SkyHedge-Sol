import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { LayoutGroup, motion, useReducedMotion } from 'framer-motion';

const SPRING = { type: 'spring' as const, stiffness: 460, damping: 14, mass: 0.72 };
const POP = [0.22, 1.35, 0.36, 1] as const;

function quiet() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function parts(text: string) {
  const match = text.match(/^([^0-9-]*)(-?\d[\d,]*(?:\.\d+)?)(.*)$/);
  if (!match) return null;
  const numeric = match[2].replace(/,/g, '');
  const value = Number(numeric);
  if (!Number.isFinite(value)) return null;
  const decimals = numeric.includes('.') ? numeric.split('.')[1].length : 0;
  return { prefix: match[1], value, suffix: match[3], decimals };
}

function easeOutBack(t: number) {
  const c1 = 1.25;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
}

/** Counts a displayed number up, then settles on the exact source text. */
export function TweenText({ text, ms = 700 }: { text: string; ms?: number }) {
  const [shown, setShown] = useState(text);
  const previous = useRef<string | null>(null);
  const frame = useRef(0);
  useLayoutEffect(() => {
    const next = parts(text);
    const prior = previous.current == null ? null : parts(previous.current);
    const first = previous.current == null;
    previous.current = text;
    if (!next || quiet()) {
      setShown(text);
      return;
    }
    const from = first ? 0 : prior && prior.prefix === next.prefix && prior.suffix === next.suffix ? prior.value : null;
    if (from == null || from === next.value) {
      setShown(text);
      return;
    }
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = easeOutBack(t);
      const value = from + (next.value - from) * eased;
      setShown(t < 1
        ? `${next.prefix}${value.toLocaleString('en-US', { minimumFractionDigits: next.decimals, maximumFractionDigits: next.decimals })}${next.suffix}`
        : text);
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, [text, ms]);
  return <>{shown}</>;
}

export function PhoneFrame({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion() || quiet();
  return (
    <motion.div
      className="appx-col"
      initial={reduced ? { opacity: 1 } : { opacity: 0.2, y: 32 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduced ? { duration: 0.15 } : { ...SPRING, stiffness: 280 }}
    >
      {children}
    </motion.div>
  );
}

export function Screen({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion() || quiet();
  return (
    <motion.div
      className="appx-screen-in"
      initial={reduced ? { opacity: 1 } : { opacity: 0.15, x: 56 }}
      animate={{ opacity: 1, x: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0.2, x: -48 }}
      transition={reduced ? { duration: 0.15 } : { duration: 0.4, ease: POP }}
    >
      {children}
    </motion.div>
  );
}

export function Rise({ index = 0, from = 'up', children, className }: { index?: number; from?: 'up' | 'right'; children: ReactNode; className?: string }) {
  const reduced = useReducedMotion() || quiet();
  const initial = reduced ? { opacity: 1 } : from === 'right' ? { opacity: 0.15, x: 48 } : { opacity: 0.15, y: 40 };
  return (
    <motion.div
      className={className ? `appx-rise ${className}` : 'appx-rise'}
      initial={initial}
      animate={{ opacity: 1, x: 0, y: 0 }}
      transition={reduced ? { duration: 0.12 } : { ...SPRING, delay: Math.min(index, 10) * 0.09 }}
    >
      {children}
    </motion.div>
  );
}

export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  const reduced = useReducedMotion() || quiet();
  return (
    <motion.div
      className={className}
      initial={reduced ? { opacity: 1 } : { opacity: 0.2, y: 22, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={reduced ? { duration: 0.12 } : { ...SPRING, delay }}
    >
      {children}
    </motion.div>
  );
}

/** Selected chip shares one highlight that springs between options. */
export function SlidingPills({ layoutId, children }: { layoutId: string; selection?: string; children: ReactNode }) {
  return (
    <LayoutGroup id={layoutId}>
      <div className="appx-pills appx-pills-ready">{children}</div>
    </LayoutGroup>
  );
}

export function ChoicePill({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  const reduced = useReducedMotion() || quiet();
  return (
    <button type="button" className="appx-pill" aria-pressed={pressed} onClick={onClick}>
      {pressed ? (
        <motion.span
          layoutId="chip-highlight"
          className="appx-pill-ind"
          transition={reduced ? { duration: 0.12 } : { type: 'spring', stiffness: 520, damping: 28 }}
        />
      ) : null}
      <span className="appx-pill-label">{children}</span>
    </button>
  );
}

export function ReviewSheet({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion() || quiet();
  return (
    <motion.section
      className="appx-sheet"
      aria-label="Review trade"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: reduced ? 0.12 : 0.28 }}
    >
      <motion.div
        className="appx-sheet-panel"
        initial={reduced ? { opacity: 0 } : { y: 72, opacity: 0.6 }}
        animate={{ y: 0, opacity: 1 }}
        transition={reduced ? { duration: 0.15 } : { type: 'spring', stiffness: 340, damping: 24 }}
      >
        {children}
      </motion.div>
    </motion.section>
  );
}

export function SuccessMark({ payout }: { payout?: string }) {
  const reduced = useReducedMotion() || quiet();
  return (
    <motion.div className="appx-success" aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
      <motion.div
        className="appx-success-mark"
        initial={reduced ? { opacity: 0 } : { scale: 0 }}
        animate={reduced ? { opacity: 1, scale: 1 } : { scale: [0, 1.18, 1] }}
        transition={reduced ? { duration: 0.15 } : { duration: 0.7, times: [0, 0.55, 1], ease: POP }}
      >
        <span className="appx-success-ring" />
        <svg viewBox="0 0 48 48" width="96" height="96">
          <circle cx="24" cy="24" r="20" />
          <path d="M15 25.2 L21.2 31.2 L33.5 17.5" />
        </svg>
      </motion.div>
      {payout ? <p className="appx-success-pay"><TweenText text={payout} ms={700} /></p> : null}
    </motion.div>
  );
}

export function Shimmer({ label }: { label: string }) {
  return <span className="appx-shimmer" role="status" aria-label={label} />;
}
