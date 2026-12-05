import { ChartBar, CloudRain, Shield, Snowflake, Sun, ThermometerSimple, Wallet, Wind } from '@phosphor-icons/react';

export const PERILS = ['rain', 'wind', 'snow', 'heat', 'cold'] as const;
export type Peril = (typeof PERILS)[number];

const GLYPH = { rain: CloudRain, wind: Wind, snow: Snowflake, heat: Sun, cold: ThermometerSimple } as const;
const GLYPH_SIZE = { 24: 14, 32: 18, 36: 20, 40: 22, 44: 24 } as const;

export function PerilAvatar({ peril, size = 40 }: { peril: Peril; size?: keyof typeof GLYPH_SIZE }) {
  const Icon = GLYPH[peril];
  return (
    <span className={`appx-avatar appx-avatar-${peril}`} style={{ width: size, height: size }} aria-hidden="true">
      <Icon size={GLYPH_SIZE[size]} weight="bold" />
    </span>
  );
}

const TAB = { markets: ChartBar, protect: Shield, wallet: Wallet } as const;

export function TabIcon({ name }: { name: keyof typeof TAB }) {
  const Icon = TAB[name];
  return <Icon size={22} weight="fill" aria-hidden="true" />;
}
