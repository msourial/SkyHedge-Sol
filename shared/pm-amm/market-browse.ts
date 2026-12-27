import {marketRisk, type RiskType} from './hedge-risk';

export const BROWSE_PERILS = ['all', 'rain', 'snow', 'wind', 'heat', 'cold'] as const;
export type BrowsePeril = (typeof BROWSE_PERILS)[number];

export interface BrowseEntry {
  name: string;
  spec: {city: string; source?: 'noaa' | 'eccc'; peril?: 'rain' | 'snow' | 'wind' | 'heat' | 'cold'; riskType?: RiskType};
}

/** Rain includes total precipitation. Snow matches that same measurement, not rain-only markets. */
export function matchesPeril(entry: BrowseEntry, peril: BrowsePeril): boolean {
  if (peril === 'all') return true;
  const risk = marketRisk(entry);
  if (peril === 'rain') return risk === 'rain' || risk === 'total precipitation';
  if (peril === 'snow') return risk === 'snow' || risk === 'total precipitation';
  return risk === peril;
}

export function matchesCity(entry: BrowseEntry, city: string): boolean {
  return city === 'all' || entry.spec.city === city;
}

export function perilEmptyCopy(peril: BrowsePeril): string | null {
  if (peril === 'wind' || peril === 'heat' || peril === 'cold') {
    return `No Devnet market for ${peril} yet. Rain, snow, wind, heat and cold stay in the same list; only markets that exist are shown.`;
  }
  return null;
}

export function cityNames(entries: BrowseEntry[]): string[] {
  const names: string[] = [];
  for (const entry of entries) {
    if (!names.includes(entry.spec.city)) names.push(entry.spec.city);
  }
  return names;
}
