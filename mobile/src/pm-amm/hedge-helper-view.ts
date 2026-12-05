import type { MarketAccount } from '@pm-amm/sdk';
import { marketRisk, riskLabel, suggestHedge, type HedgeCatalog, type HedgeResult, type HedgeSuggestion } from '../../../shared/pm-amm/hedge-helper.ts';
import { units } from '../../../shared/pm-amm/client.ts';
import { money, pmWindowLabel, stationTitle } from './view.ts';
import { formatTrigger } from './display-units.ts';

export const HELPER_PLACEHOLDER = 'Montreal, snow over 10 mm, Dec 14 to Dec 16, budget 20 mUSDC';
export const RULE_NOTE = 'Parsed on this phone with fixed rules, no AI service. Yearless dates use 2026; “this week” and “next week” mean Monday–Sunday in UTC.';
export const HELPER_NOTE = 'Nothing is traded until you review and approve in your wallet.';

/** Amount text for the existing trade screen: exactly the quoted raw input, up to six decimals. */
export const amountText = (raw: number) => (raw / 1e6).toFixed(6).replace(/\.?0+$/, '');

export interface HelperRow { label: string; value: string }
export interface HelperView {
  message: string;
  issues: string[];
  parsed: HelperRow[];
  suggestion?: { title: string; subline: string; rows: HelperRow[]; reason: string; amount: string; value: HedgeSuggestion };
  closest: { key: string; title: string; subline: string; status: string; differences: string[] }[];
}
const dates = (start?: string, end?: string) => start && end ? pmWindowLabel({ start, end }) : 'Needed';
const marketTitle = (m: HedgeSuggestion['market']) => `${m.spec.city} · ${riskLabel(marketRisk(m))}`;
type Station = { spec: { stationName?: string } };
const station = (m: HedgeSuggestion['market']) => (m as unknown as Station).spec.stationName;
const subline = (m: HedgeSuggestion['market']) => [station(m) ? stationTitle(station(m)!) : null, pmWindowLabel(m.spec), `≥ ${formatTrigger(m.spec.city, 'rain', m.spec.thresholdTenths / 10).label}`].filter(Boolean).join(' · ');

/** Pure view model for the native helper. Uses only the supplied catalog and Devnet states. */
export function helperView(input: string, catalog: HedgeCatalog, states: Record<string, MarketAccount>, now = new Date()): HelperView {
  const result: HedgeResult = suggestHedge(input, catalog, states, now), r = result.request;
  const view: HelperView = {
    message: result.message,
    issues: result.issues,
    parsed: [
      { label: 'Location', value: r.location ?? 'Needed' },
      { label: 'Weather risk', value: r.riskType ? riskLabel(r.riskType) : 'Needed' },
      { label: 'Dates', value: dates(r.startDate, r.endDate) },
      { label: 'Strike', value: r.strikeLabel ? `≥ ${r.strikeLabel}` : r.thresholdTenths != null ? `≥ ${formatTrigger(r.location ?? '', 'rain', r.thresholdTenths / 10).label}` : 'Any listed strike' },
      { label: 'Budget', value: r.maxPay ? `${r.maxPay} mUSDC` : 'Needed' },
    ],
    closest: result.closest.map(c => ({ key: c.address, title: marketTitle(c.market), subline: subline(c.market), status: c.status, differences: c.differences })),
  };
  if (result.suggestion) view.suggestion = suggestionCard(result.suggestion);
  return view;
}

export function suggestionCard(s: HedgeSuggestion): NonNullable<HelperView['suggestion']> {
  const side = s.direction === 'usdcToYes' ? 'Yes' : 'No';
  return {
    title: `${marketTitle(s.market)} · ${side}`,
    subline: subline(s.market),
    rows: [
      { label: 'You pay (estimate)', value: `${units(s.q.amount)} mUSDC` },
      { label: 'Shares (estimate)', value: `${money(s.q.out)} ${side}` },
      { label: 'Fee included (estimate)', value: `${units(s.q.fee)} mUSDC` },
    ],
    reason: s.reason,
    amount: amountText(s.q.amount),
    value: s,
  };
}
