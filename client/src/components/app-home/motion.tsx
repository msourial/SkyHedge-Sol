import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

const BEZIER = [0.4, 0, 0.2, 1] as const;

function easeInOut(t: number): number {
  const [x1, y1, x2, y2] = BEZIER;
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sample = (u: number, a: number, b: number, c: number) => ((a * u + b) * u + c) * u;
  const slope = (u: number) => (3 * ax * u + 2 * bx) * u + cx;
  let u = t;
  for (let i = 0; i < 6; i++) {
    const dx = sample(u, ax, bx, cx) - t;
    const d = slope(u);
    if (Math.abs(dx) < 1e-4 || d === 0) break;
    u = Math.min(1, Math.max(0, u - dx / d));
  }
  return sample(u, ay, by, cy);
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

/** Tweens a displayed number. The first paint is the real value. */
export function TweenText({ text, ms = 420 }: { text: string; ms?: number }) {
  const [shown, setShown] = useState(text);
  const previous = useRef(text);
  const frame = useRef(0);
  useLayoutEffect(() => {
    const next = parts(text);
    const prior = parts(previous.current);
    const before = previous.current;
    previous.current = text;
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!next || !prior || reduced || before === text || next.prefix !== prior.prefix || next.suffix !== prior.suffix) {
      setShown(text);
      return;
    }
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const value = prior.value + (next.value - prior.value) * easeInOut(t);
      setShown(t < 1 ? `${next.prefix}${value.toLocaleString('en-US', { minimumFractionDigits: next.decimals, maximumFractionDigits: next.decimals })}${next.suffix}` : text);
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, [text, ms]);
  return <>{shown}</>;
}

/** White expiry pill that slides between the selected option. */
export function SlidingPills({ selection, children }: { selection: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const root = row.current;
    if (!root) return;
    const measure = () => {
      const selected = root.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!selected) return;
      const next = { x: selected.offsetLeft, y: selected.offsetTop, w: selected.offsetWidth, h: selected.offsetHeight };
      setBox(current => current && current.x === next.x && current.y === next.y && current.w === next.w && current.h === next.h ? current : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [selection]);
  return (
    <div className={box ? 'appx-pills appx-pills-ready' : 'appx-pills'} ref={row}>
      {box ? <span className="appx-pill-ind" style={{ width: box.w, height: box.h, transform: `translate3d(${box.x}px,${box.y}px,0)` }} aria-hidden="true" /> : null}
      {children}
    </div>
  );
}

export function SuccessMark() {
  return (
    <div className="appx-success" aria-hidden="true">
      <svg viewBox="0 0 48 48" width="56" height="56">
        <circle cx="24" cy="24" r="20" />
        <path d="M15 25.2 L21.2 31.2 L33.5 17.5" />
      </svg>
    </div>
  );
}
