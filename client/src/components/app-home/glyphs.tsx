import { ChartBar, Shield, Wallet } from '@phosphor-icons/react';

export const PERILS = ['rain', 'wind', 'snow', 'heat', 'cold'] as const;
export type Peril = (typeof PERILS)[number];

function RainGlyph() {
  return (
    <svg viewBox="0 0 32 32" className="appx-glyph" aria-hidden="true">
      <path d="M11 15h12a5 5 0 0 0 .4-10 7 7 0 0 0-13.4 2A4 4 0 0 0 11 15z" fill="currentColor" />
      <g className="appx-drops" fill="currentColor">
        <rect x="10" y="17" width="2" height="5" rx="1" />
        <rect x="15" y="17" width="2" height="5" rx="1" />
        <rect x="20" y="17" width="2" height="5" rx="1" />
      </g>
    </svg>
  );
}

function SnowGlyph() {
  return (
    <svg viewBox="0 0 32 32" className="appx-glyph" aria-hidden="true">
      <g className="appx-flakes" fill="currentColor">
        <circle cx="10" cy="10" r="2.2" />
        <circle cx="20" cy="8" r="1.6" />
        <circle cx="16" cy="16" r="2.4" />
        <circle cx="9" cy="22" r="1.5" />
        <circle cx="22" cy="21" r="2" />
      </g>
    </svg>
  );
}

function WindGlyph() {
  return (
    <svg viewBox="0 0 32 32" className="appx-glyph" aria-hidden="true">
      <g className="appx-gusts" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none">
        <path d="M6 11h14" />
        <path d="M8 16h16" />
        <path d="M6 21h12" />
      </g>
    </svg>
  );
}

function HeatGlyph() {
  return (
    <svg viewBox="0 0 32 32" className="appx-glyph" aria-hidden="true">
      <g className="appx-rays" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M16 4v4M16 24v4M4 16h4M24 16h4M7.5 7.5l2.8 2.8M21.7 21.7l2.8 2.8M24.5 7.5l-2.8 2.8M10.3 21.7l-2.8 2.8" />
      </g>
      <circle className="appx-sun" cx="16" cy="16" r="4.5" fill="currentColor" />
    </svg>
  );
}

function ColdGlyph() {
  return (
    <svg viewBox="0 0 32 32" className="appx-glyph" aria-hidden="true">
      <g className="appx-frost" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M16 5v22M6 10l20 12M26 10L6 22" />
        <path d="M16 5l-3 3M16 5l3 3M16 27l-3-3M16 27l3-3" />
      </g>
    </svg>
  );
}

const SCENE = { rain: RainGlyph, snow: SnowGlyph, wind: WindGlyph, heat: HeatGlyph, cold: ColdGlyph } as const;

export function PerilAvatar({ peril, size = 40 }: { peril: Peril; size?: number }) {
  const Scene = SCENE[peril];
  return (
    <span className={`appx-avatar appx-avatar-${peril}`} style={{ width: size, height: size }} aria-hidden="true">
      <Scene />
    </span>
  );
}

const TAB = { markets: ChartBar, protect: Shield, wallet: Wallet } as const;

export function TabIcon({ name }: { name: keyof typeof TAB }) {
  const Icon = TAB[name];
  return <Icon size={22} weight="fill" aria-hidden="true" />;
}
