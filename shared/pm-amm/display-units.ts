import type { PerilId } from '../ui-types.ts';

/**
 * US cities from shared/cities.ts. This module does not import that file:
 * it pulls Node crypto. display-units.test.ts checks this list still matches.
 */
export const US_CITIES = [
  'New York', 'Dallas', 'Des Moines', 'Chicago', 'Miami', 'Seattle', 'Los Angeles', 'Boston', 'Austin',
] as const;

const US = new Set<string>(US_CITIES);

/** Canada and every other city stay metric. Display only; chain thresholds stay in metric units. */
export function usesImperial(city: string): boolean {
  return US.has(city);
}

export interface TriggerFace {
  amount: string;
  unit: string;
  /** "0.39 in" or "10 mm". */
  label: string;
  /** Suffix beside the hero numeral for a Yes strike. */
  more: string;
  /** Suffix when the side pays below the strike. */
  below: string;
}

const places = (n: number, digits: number) => n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const plain = (n: number) => Number.isInteger(n) ? String(n) : places(n, 1);

/** Half-inch steps that land on a whole tenth of a millimetre: 0.5, 1, 2. */
export function exactInchAmount(mm: number): string | null {
  const tenths = Math.round(mm * 10);
  if (Math.abs(mm * 10 - tenths) > 1e-6 || tenths % 127 !== 0) return null;
  const inches = tenths / 254;
  return Number.isInteger(inches) ? String(inches) : inches.toFixed(1);
}

/** True when a US rain/snow threshold is a half-inch step that NOAA can record exactly (0.5, 1, 2, …). */
export function isExactInchRain(thresholdTenths: number): boolean {
  return exactInchAmount(thresholdTenths / 10) !== null;
}

/** US rain strikes that would display as a converted fraction, e.g. 0.39 in or 0.98 in. Canada stays metric. */
export function isUsNonRoundInchRain(spec: { city: string; thresholdTenths: number }): boolean {
  return usesImperial(spec.city) && !isExactInchRain(spec.thresholdTenths);
}

function face(amount: string, unit: string, joined = `${amount} ${unit}`): TriggerFace {
  return { amount, unit, label: joined, more: `${unit} or more`, below: unit };
}

/** Rain and snow take millimetres, wind takes metres per second, heat and cold take °C. */
export function formatTrigger(city: string, peril: PerilId, metric: number): TriggerFace {
  if (usesImperial(city)) {
    if (peril === 'rain' || peril === 'snow') {
      const exact = exactInchAmount(metric);
      return face(exact ?? places(metric / 25.4, 2), 'in');
    }
    if (peril === 'wind') return face(String(Math.round(metric * 2.2369362920544)), 'mph');
    const degrees = String(Math.round(metric * 9 / 5 + 32));
    return face(degrees, '°F', `${degrees}°F`);
  }
  if (peril === 'rain' || peril === 'snow') return face(plain(metric), 'mm');
  if (peril === 'wind') return face(plain(metric), 'm/s');
  const degrees = plain(metric);
  return face(degrees, '°C', `${degrees}°C`);
}

export function rainFace(spec: { city: string; thresholdTenths: number }): TriggerFace {
  return formatTrigger(spec.city, 'rain', spec.thresholdTenths / 10);
}

export function marketSelectName(spec: { city: string; thresholdTenths: number; start: string }, suffix = 'market'): string {
  return `Select ${spec.city} ${rainFace(spec).label} ${spec.start} ${suffix}`;
}

/** Cities the helper names. Non-US names keep the following millimetres in millimetres. */
const REPLY_CITIES = [...US_CITIES, 'Toronto', 'Montreal', 'Dubai'].sort((a, b) => b.length - a.length);
const cityPattern = new RegExp(REPLY_CITIES.map((city) => city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gi');

/**
 * The server catalog is millimetres. Rewrite strike amounts that belong to a US
 * city into the same inches the screen shows. Toronto and Montreal stay in millimetres.
 */
export function replyInCityUnits(text: string): string {
  const mentions: { index: number; city: string }[] = [];
  for (const match of text.matchAll(cityPattern)) {
    const city = REPLY_CITIES.find((name) => name.toLowerCase() === match[0].toLowerCase());
    if (city && match.index != null) mentions.push({ index: match.index, city });
  }
  return text.replace(/(\d+(?:\.\d+)?)\s*mm\b/gi, (original, raw: string, offset: number) => {
    let city: string | undefined;
    for (const mention of mentions) {
      if (mention.index < offset) city = mention.city;
      else break;
    }
    if (!city || !usesImperial(city)) return original;
    const mm = Number(raw);
    if (!Number.isFinite(mm)) return original;
    return formatTrigger(city, 'rain', mm).label;
  });
}
