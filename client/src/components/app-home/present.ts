import type { MarketAccount, SwapDirection } from '@pm-amm/sdk';
import { marketState, quote } from '@shared/pm-amm/trading';
import type { MarketSpec } from '@shared/pm-amm/spec';

export const CITY_LEAD = ['New York', 'Toronto', 'Chicago', 'Montreal'] as const;
export const LOT_RAW = 100_000_000;

const PLACES: Record<string, string> = {
  'NY CITY CNTRL PARK': 'Central Park, NYC',
  'CHICAGO OHARE INTL AP': "O'Hare",
  'TORONTO INTL A': 'Toronto Pearson',
  'MONTREAL INTL A': 'Montréal–Trudeau',
};

export function placeName(station: string): string {
  return PLACES[station] ?? station;
}

export function orderCities(names: readonly string[]): string[] {
  const unique = [...new Set(names)];
  return unique.sort((a, b) => {
    const ia = CITY_LEAD.indexOf(a as (typeof CITY_LEAD)[number]);
    const ib = CITY_LEAD.indexOf(b as (typeof CITY_LEAD)[number]);
    if (ia === -1 && ib === -1) return a.localeCompare(b);
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });
}

export function windowLabel(spec: Pick<MarketSpec, 'start' | 'end'>): string {
  const fmt = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  };
  const a = fmt(spec.start);
  const b = fmt(spec.end);
  if (spec.start === spec.end) return a;
  const [am, ad] = a.split(' ');
  const [bm, bd] = b.split(' ');
  return am === bm ? `${am} ${ad}–${bd}` : `${a} – ${b}`;
}

export function wholeChance(state: MarketAccount, side: SwapDirection, now?: number): string {
  const yes = Math.round(marketState(state, now).price * 100);
  const pct = Math.min(100, Math.max(0, side === 'usdcToNo' ? 100 - yes : yes));
  return `${pct}%`;
}

export function money2(raw: number): string {
  return (raw / 1e6).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function countdown(spec: MarketSpec, now: number): string | null {
  if (spec.endTs <= now) return null;
  const s = spec.endTs - now;
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  return d > 0 ? `Trading closes in ${d}d ${h}h` : `Trading closes in ${h}h ${Math.floor((s % 3600) / 60)}m`;
}

/** Observation end, only when the catalog actually has that date and it is after trading closes. */
export function settlementNote(spec: MarketSpec): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(spec.end) || !Number.isFinite(spec.endTs)) return null;
  const [y, m, d] = spec.end.split('-').map(Number);
  const endDay = Date.UTC(y, m - 1, d) / 1000;
  if (spec.endTs >= endDay) return null;
  const label = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return `Settles after ${label}`;
}

/** mUSDC quoted to receive 100 mUSDC if this side wins. Null when the market cannot trade. */
export function pricePerHundred(state: MarketAccount, side: SwapDirection, now?: number): { premiumRaw: number; multiple: string } | null {
  const face = marketState(state, now);
  if (face.resolved || face.expired) return null;
  const tryQuote = (amount: number) => {
    if (!Number.isSafeInteger(amount) || amount <= 0) return null;
    try { return quote(state, side, amount, now); } catch { return null; }
  };
  let hi = 1_000_000;
  let probed = tryQuote(hi);
  while (probed && probed.out < LOT_RAW && hi < 100_000_000_000) {
    const nextHi = Math.min(hi * 2, 100_000_000_000);
    if (nextHi === hi) break;
    const next = tryQuote(nextHi);
    if (!next) break;
    hi = nextHi;
    probed = next;
  }
  if (!probed || probed.out < LOT_RAW) return null;
  let lo = 1;
  let best = hi;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const got = tryQuote(mid);
    if (got && got.out >= LOT_RAW) { best = mid; hi = mid - 1; }
    else lo = mid + 1;
  }
  const final = tryQuote(best);
  if (!final || final.out < LOT_RAW) return null;
  const tenths = Math.floor((LOT_RAW * 10) / best);
  return { premiumRaw: best, multiple: `${Math.floor(tenths / 10)}.${tenths % 10}×` };
}
