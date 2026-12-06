import { ChartBar, CloudRain, Shield, Snowflake, Sun, ThermometerSimple, Wallet, Wind } from '@phosphor-icons/react';

export const PERILS = ['rain', 'wind', 'snow', 'heat', 'cold'] as const;
export type Peril = (typeof PERILS)[number];

const ICON = { rain: CloudRain, snow: Snowflake, wind: Wind, heat: Sun, cold: ThermometerSimple } as const;

function RainDrops() {
  return (
    <svg className="appx-shot appx-drops" viewBox="0 0 24 24" aria-hidden="true">
      <line x1="8" y1="15" x2="8" y2="18" />
      <line x1="12" y1="15" x2="12" y2="18" />
      <line x1="16" y1="15" x2="16" y2="18" />
    </svg>
  );
}

function WindLines() {
  return (
    <svg className="appx-shot appx-gusts" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 9h10" />
      <path d="M7 12h12" />
      <path d="M5 15h8" />
    </svg>
  );
}

function HeatRays() {
  return (
    <svg className="appx-shot appx-rays" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2 2M16.4 16.4l2 2M18.4 5.6l-2 2M7.6 16.4l-2 2" />
    </svg>
  );
}

function Mercury() {
  return (
    <svg className="appx-shot appx-mercury" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="11" y="7" width="2" height="9" rx="1" />
    </svg>
  );
}

export function PerilAvatar({ peril, size = 40 }: { peril: Peril; size?: number }) {
  const Icon = ICON[peril];
  return (
    <span className={`appx-avatar appx-avatar-${peril} appx-peril appx-peril-${peril}`} style={{ width: size, height: size }} aria-hidden="true">
      <Icon size={Math.round(size * 0.5)} weight="bold" />
      {peril === 'rain' ? <RainDrops /> : null}
      {peril === 'wind' ? <WindLines /> : null}
      {peril === 'heat' ? <HeatRays /> : null}
      {peril === 'cold' ? <Mercury /> : null}
    </span>
  );
}

const TAB = { markets: ChartBar, protect: Shield, wallet: Wallet } as const;

export function TabIcon({ name }: { name: keyof typeof TAB }) {
  const Icon = TAB[name];
  return <Icon size={22} weight="fill" aria-hidden="true" />;
}
