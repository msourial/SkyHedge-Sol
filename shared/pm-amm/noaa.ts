import {days, type MarketSpec} from './spec';
import {specPeril, type PmPeril} from './peril';
export function evaluate(spec: MarketSpec, rows: unknown) {
  if (specPeril(spec) !== 'rain') return evaluateElement(spec, rows);
  const expected = days(spec);
  if (!Array.isArray(rows) || rows.length !== expected.length) throw Error('Expected exactly one observation per day');
  const values = new Map<string, number>();
  for (const row of rows) {
    if (!row || row.STATION !== spec.station || !expected.includes(row.DATE) || values.has(row.DATE)) throw Error('Unexpected or duplicate station/day');
    if (typeof row.PRCP !== 'string' || !/^\d+(\.\d)?$/.test(row.PRCP)) throw Error('Invalid daily PRCP');
    const flags = typeof row.PRCP_ATTRIBUTES === 'string' ? row.PRCP_ATTRIBUTES.split(',') : [];
    if (flags.length !== 4 || flags[1] !== '') throw Error('Missing attributes or NOAA quality flag');
    const tenths = BigInt(row.PRCP.replace('.', '')) * (row.PRCP.includes('.') ? 1n : 10n);
    if (tenths > BigInt(Number.MAX_SAFE_INTEGER)) throw Error('PRCP overflow');
    values.set(row.DATE, Number(tenths));
  }
  const perDay = expected.map(date => ({date, tenths: values.get(date)!}));
  const total = perDay.reduce((sum, d) => sum + BigInt(d.tenths), 0n);
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) throw Error('PRCP total overflow');
  if (!Number.isSafeInteger(spec.thresholdTenths) || spec.thresholdTenths < 0) throw Error('Invalid threshold');
  return {perDay, totalTenths:Number(total), thresholdTenths:spec.thresholdTenths, outcome:total >= BigInt(spec.thresholdTenths) ? 'yes' as const : 'no' as const};
}

const ELEMENT: Record<Exclude<PmPeril, 'rain'>, {field: string; attr: string; aggregate: 'sum' | 'max' | 'min'; signed: boolean; toTenths: (nativeTenths: number) => number}> = {
  snow: {field: 'SNOW', attr: 'SNOW_ATTRIBUTES', aggregate: 'sum', signed: false, toTenths: (mmTenths) => Math.round(mmTenths / 10)},
  wind: {field: 'WSF5', attr: 'WSF5_ATTRIBUTES', aggregate: 'max', signed: false, toTenths: (msTenths) => Math.round(msTenths * 3.6)},
  heat: {field: 'TMAX', attr: 'TMAX_ATTRIBUTES', aggregate: 'max', signed: true, toTenths: (n) => n},
  cold: {field: 'TMIN', attr: 'TMIN_ATTRIBUTES', aggregate: 'min', signed: true, toTenths: (n) => n},
};

function readTenths(raw: string, signed: boolean): number {
  if (typeof raw !== 'string' || !(signed ? /^-?\d+(\.\d)?$/ : /^\d+(\.\d)?$/).test(raw)) throw Error('Invalid daily observation');
  const negative = raw.startsWith('-');
  const digits = negative ? raw.slice(1) : raw;
  const tenths = BigInt(digits.replace('.', '')) * (digits.includes('.') ? 1n : 10n);
  if (tenths > BigInt(Number.MAX_SAFE_INTEGER)) throw Error('Observation overflow');
  return negative ? -Number(tenths) : Number(tenths);
}

/** SNOW is a millimetre sum. WSF5 is metres per second, stored as km/h tenths. TMAX/TMIN are °C tenths. */
export function evaluateElement(spec: MarketSpec, rows: unknown) {
  const peril = specPeril(spec);
  if (peril === 'rain') throw Error('Rain uses the precipitation sum');
  const rule = ELEMENT[peril];
  const expected = days(spec);
  if (!Array.isArray(rows) || rows.length !== expected.length) throw Error('Expected exactly one observation per day');
  const values = new Map<string, number>();
  for (const row of rows) {
    if (!row || row.STATION !== spec.station || !expected.includes(row.DATE) || values.has(row.DATE)) throw Error('Unexpected or duplicate station/day');
    const flags = typeof row[rule.attr] === 'string' ? row[rule.attr].split(',') : [];
    if (flags.length !== 4 || flags[1] !== '') throw Error('Missing attributes or NOAA quality flag');
    values.set(row.DATE, rule.toTenths(readTenths(row[rule.field], rule.signed)));
  }
  const perDay = expected.map(date => ({date, tenths: values.get(date)!}));
  const nums = perDay.map(day => day.tenths);
  const totalTenths = rule.aggregate === 'sum' ? nums.reduce((sum, n) => sum + n, 0) : rule.aggregate === 'max' ? Math.max(...nums) : Math.min(...nums);
  if (!Number.isSafeInteger(totalTenths) || !Number.isSafeInteger(spec.thresholdTenths)) throw Error('Invalid threshold');
  const yes = peril === 'cold' ? totalTenths <= spec.thresholdTenths : totalTenths >= spec.thresholdTenths;
  return {perDay, totalTenths, thresholdTenths: spec.thresholdTenths, outcome: yes ? 'yes' as const : 'no' as const};
}
export interface Evidence {
  market: string; spec: MarketSpec; url: string; raw: string; fetchedAt: string; sha256: string;
  evaluation: ReturnType<typeof evaluate>; resolveTx: string | null;
}
