import type { HedgeCatalog, HedgeMarket } from "../../../shared/pm-amm/hedge-helper.ts";
import { marketRisk } from "../../../shared/pm-amm/hedge-helper.ts";
import { pmWindowLabel } from "./view.ts";
import { exactInchAmount, usesImperial } from "./display-units.ts";
import { windowHasEnded } from "./open-window.ts";

export interface HelperExample { text: string }

const BUDGETS = [20, 25, 10, 50] as const;
type PerilWord = "rain" | "snow" | "wind" | "heat" | "cold";

function perilWord(market: HedgeMarket): PerilWord | null {
  const risk = marketRisk(market);
  if (risk === "rain" || risk === "total precipitation") return "rain";
  if (risk === "snow" || risk === "wind" || risk === "heat" || risk === "cold") return risk;
  return null;
}

function week(nowSec: number, next: boolean) {
  const day = new Date(nowSec * 1000);
  const monday = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()));
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7) + (next ? 7 : 0));
  return { start: monday.toISOString().slice(0, 10), end: new Date(monday.getTime() + 6 * 86400000).toISOString().slice(0, 10) };
}

function inside(spec: { start: string; end: string }, range: { start: string; end: string }) {
  return spec.start >= range.start && spec.end <= range.end;
}

function datePhrase(spec: { start: string; end: string }, nowSec: number) {
  if (inside(spec, week(nowSec, true))) return "next week";
  if (inside(spec, week(nowSec, false))) return "this week";
  return pmWindowLabel(spec).replaceAll("–", "-");
}

function inchChip(metric: number): string | null {
  const amount = exactInchAmount(metric);
  if (!amount) return null;
  if (amount === "1") return "1 inch";
  if (amount === "0.5") return "0.5 inch";
  return `${amount} inches`;
}

/** Exact inch strikes, whole °F multiples of 5, or whole mph multiples of 5. */
function roundStrike(city: string, peril: PerilWord, metric: number, peers: { metric: number }[]): string | null {
  if (peril === "snow" && usesImperial(city)) {
    const inches = metric / 2.54;
    const label = Number.isInteger(inches) ? `${inches} inch` : `${inches.toFixed(1)} inches`;
    return label;
  }
  if (peril === "rain" && usesImperial(city)) {
    const label = inchChip(metric);
    if (!label) return null;
    const nearest = peers.reduce((best, peer) => Math.abs(peer.metric * 10 - metric * 10) < Math.abs(best.metric * 10 - metric * 10) ? peer : best);
    return nearest.metric === metric ? label : null;
  }
  if (peril === "wind" && usesImperial(city)) {
    const mph = Math.round((metric * 0.621371) / 5) * 5;
    return mph > 0 ? `${mph} mph` : null;
  }
  if ((peril === "heat" || peril === "cold") && usesImperial(city)) {
    const degrees = Math.round(((metric * 9) / 5 + 32) / 5) * 5;
    return `${degrees}°F`;
  }
  if (peril === "snow") {
    const label = Number.isInteger(metric) ? String(metric) : metric.toFixed(1);
    return `${label} cm`;
  }
  if (peril === "rain") {
    const label = Number.isInteger(metric) ? String(metric) : metric.toFixed(1);
    return `${label} mm`;
  }
  return null;
}

/** Example prompts for one city. Numbers come from markets that are still open. */
export function helperExamples(catalog: HedgeCatalog, city: string, nowSec = Math.floor(Date.now() / 1000)): HelperExample[] {
  const live = Object.values(catalog).filter((market) => !market.hidden && market.spec.city === city && !market.spec.historicalDemo && !windowHasEnded(market.spec, nowSec) && perilWord(market));
  if (!live.length) return [];
  const perils = [...new Set(live.map((market) => perilWord(market)!))];
  const primary = perils.includes("rain") ? "rain" : perils[0];
  const rows = live.filter((market) => perilWord(market) === primary).sort((a, b) => a.spec.endTs - b.spec.endTs || a.spec.thresholdTenths - b.spec.thresholdTenths);
  const peers = rows.map((market) => ({ metric: market.spec.thresholdTenths / 10 }));
  const soonest = rows[0];
  const oneInch = rows.find((market) => market.spec.thresholdTenths === 254);
  const strikeRow = oneInch ?? [...rows].reverse().find((market) => roundStrike(city, primary, market.spec.thresholdTenths / 10, peers)) ?? soonest;
  const soonestDate = datePhrase(soonest.spec, nowSec);
  const strikeDate = datePhrase(strikeRow.spec, nowSec);
  const strike = roundStrike(city, primary, strikeRow.spec.thresholdTenths / 10, peers);
  const chips = [
    `${city} ${primary} ${soonestDate}, budget ${BUDGETS[0]} mUSDC`,
    strike ? `${city} ${primary} over ${strike} ${strikeDate}, budget ${BUDGETS[1]} mUSDC` : "",
    `I'm running an outdoor event in ${city} ${soonestDate}, what can I hedge?`,
  ];
  const extra = perils.find((peril) => peril !== primary);
  if (extra) {
    const more = live.filter((market) => perilWord(market) === extra).sort((a, b) => a.spec.endTs - b.spec.endTs);
    const sample = more[0];
    const label = roundStrike(city, extra, sample.spec.thresholdTenths / 10, more.map((market) => ({ metric: market.spec.thresholdTenths / 10 })));
    if (label) chips.push(`${city} ${extra} over ${label} ${datePhrase(sample.spec, nowSec)}, budget ${BUDGETS[2]} mUSDC`);
  }
  return [...new Set(chips.filter(Boolean))].slice(0, 4).map((text) => ({ text }));
}
