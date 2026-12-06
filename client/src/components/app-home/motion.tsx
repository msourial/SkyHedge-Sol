import { useEffect, useRef, useState, type ReactNode } from 'react';

function quiet() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

let entranceOpen = true;

function useFirstEntrance() {
  const play = useRef(entranceOpen);
  useEffect(() => {
    entranceOpen = false;
  }, []);
  return play.current && !quiet();
}

/** Crossfades a value with a 4px shift. The first paint is the real text. */
export function TweenText({ text }: { text: string; ms?: number }) {
  const [shown, setShown] = useState(text);
  const [moving, setMoving] = useState(false);
  const current = useRef(text);
  useEffect(() => {
    if (text === current.current) return;
    current.current = text;
    if (quiet()) {
      setShown(text);
      return;
    }
    setMoving(true);
    const timer = window.setTimeout(() => {
      setShown(text);
      setMoving(false);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [text]);
  return <span className={moving ? 'appx-shift' : undefined}>{shown}</span>;
}

export function PhoneFrame({ children }: { children: ReactNode }) {
  return <div className="appx-col">{children}</div>;
}

export function Screen({ children }: { children: ReactNode }) {
  return <div className={quiet() ? undefined : 'appx-crossfade'}>{children}</div>;
}

export function Rise({ index = 0, children, className }: { index?: number; from?: 'up' | 'right'; children: ReactNode; className?: string }) {
  const play = useFirstEntrance();
  const name = play ? `appx-rise${className ? ` ${className}` : ''}` : className;
  return <div className={name} style={play ? { animationDelay: `${Math.min(index, 12) * 40}ms` } : undefined}>{children}</div>;
}

export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return <Rise index={Math.round(delay / 0.04)} className={className}>{children}</Rise>;
}

export function SlidingPills({ children }: { layoutId?: string; selection?: string; children: ReactNode }) {
  return <div className="appx-pills">{children}</div>;
}

export function ChoicePill({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" className="appx-pill" aria-pressed={pressed} onClick={onClick}>{children}</button>;
}

export function ReviewSheet({ children }: { children: ReactNode }) {
  return (
    <section className="appx-sheet" aria-label="Review trade">
      <div className={quiet() ? 'appx-sheet-panel' : 'appx-sheet-panel appx-rise'}>{children}</div>
    </section>
  );
}

export function Shimmer({ label }: { label: string }) {
  return <span className="appx-shimmer" role="status" aria-label={label} />;
}
