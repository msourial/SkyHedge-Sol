import {sameStrike} from './creation';
import specs from './markets.short-window.json';
import type {MarketSpec} from './spec';

export const SHORT_WINDOW_ID = 'planned-short-window';

export function shortWindowSpec(): MarketSpec {
  const spec = (specs as MarketSpec[])[0];
  if (!spec) throw Error('Missing short-window spec');
  return spec;
}

/** Hidden once create.ts has written the same strike into the catalog. */
export function plannedShortWindow(catalog: Record<string, {spec: MarketSpec}>): {id: string; spec: MarketSpec} | null {
  const spec = shortWindowSpec();
  if (Object.values(catalog).some(entry => sameStrike(entry.spec, spec))) return null;
  return {id: SHORT_WINDOW_ID, spec};
}
