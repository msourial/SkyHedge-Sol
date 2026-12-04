export interface HedgeShare {
  market: string;
  side: 'yes' | 'no';
  budget: string;
}

const MARKET = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function budgetRaw(text: string): bigint | null {
  if (!/^\d+(\.\d{1,6})?$/.test(text)) return null;
  const [whole, fraction = ''] = text.split('.');
  const raw = BigInt(whole) * 1000000n + BigInt(fraction.padEnd(6, '0'));
  if (raw <= 0n || raw > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return raw;
}

/** Decimal mUSDC with trailing zeros removed. No wallet, side name, or signature. */
export function formatBudget(raw: number): string {
  if (!Number.isSafeInteger(raw) || raw <= 0) throw Error('Invalid raw amount');
  const whole = Math.floor(raw / 1e6);
  const fraction = String(raw % 1e6).padStart(6, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : String(whole);
}

export function parseHedgeShare(search: string): HedgeShare | null {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const market = params.get('market') ?? '';
  const side = params.get('side');
  const budget = params.get('budget') ?? '';
  if (!MARKET.test(market) || (side !== 'yes' && side !== 'no') || budgetRaw(budget) === null) return null;
  return {market, side, budget};
}

export function hedgeSharePath(share: HedgeShare): string {
  if (!parseHedgeShare(`market=${share.market}&side=${share.side}&budget=${share.budget}`)) throw Error('Invalid hedge share');
  const params = new URLSearchParams({market: share.market, side: share.side, budget: share.budget});
  return `/app?${params.toString()}`;
}
