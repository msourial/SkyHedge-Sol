import type { MarketAccount } from "@pm-amm/sdk";
import { C } from "../../../shared/storm-glass.ts";
import { PERILS } from "../../../shared/peril-registry.ts";
import type { PerilId } from "../../../shared/ui-types.ts";
import { awaitingLabel } from "../../../shared/pm-amm/copy.ts";
import { days, type MarketSpec } from "../../../shared/pm-amm/spec.ts";
import { perilLabel, specPeril } from "../../../shared/pm-amm/peril.ts";
import { OPENS_SOON_NOTE, proposedFor } from "../../../shared/pm-amm/proposed-perils.ts";
import { marketState, quote } from "../../../shared/pm-amm/trading.ts";
import { chance, pmWindowLabel } from "./view.ts";
import { formatTrigger } from "./display-units.ts";
import { CITY_LEAD, DEVNET_NOTE, HERO_TAGLINE, LOT_PAYOUT_RAW, PERIL_ORDER, PRICE_NOTE, tenorSoonCopy } from "./demo-copy.ts";

export type ChipTone = "live" | "soon" | "closed";
export type TenorId = "weekly" | "monthly";
export type Side = "usdcToYes" | "usdcToNo";
export type CatalogEntries = Record<string, { spec: MarketSpec }>;

export type MarketFace = {
  tone: ChipTone;
  label: string;
  detail: string;
  countdown: string | null;
  tradable: boolean;
};

export type ExpiryChip = {
  key: string;
  label: string;
  tenor: TenorId;
  tone: ChipTone;
  status: string;
  countdown: string | null;
  placeholder: boolean;
};

export type StrikeRow = {
  address: string;
  trigger: string;
  triggerMm: number;
  kind: string;
  window: string;
  station: string;
  chance: string;
  price: string;
  multiple: string;
  tone: ChipTone;
  status: string;
  detail: string;
  countdown: string | null;
  tradable: boolean;
  selected: boolean;
};

export type DemoView = {
  tagline: string;
  devnetNote: string;
  priceNote: string;
  city: string;
  peril: PerilId;
  cities: { name: string; tone: ChipTone; status: string; address: string }[];
  perils: { id: PerilId; label: string; tone: ChipTone; status: string }[];
  expiries: ExpiryChip[];
  expiryKey: string | null;
  ladder: StrikeRow[];
  soon: { title: string; body: string } | null;
  hero: StrikeRow | null;
};

export function chipColor(tone: ChipTone): string {
  if (tone === "live") return C.mint;
  if (tone === "soon") return C.amber;
  return C.dryText;
}

/** Markets status uses the same colors as the chips: green only while trading is open. */
export function statusTone(label: string): ChipTone {
  if (/trading open|^live$/i.test(label)) return "live";
  if (/soon/i.test(label)) return "soon";
  return "closed";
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

export function tenorForSpec(spec: Pick<MarketSpec, "start" | "end">): TenorId {
  return days(spec).length >= 28 ? "monthly" : "weekly";
}

export function expiryKey(spec: Pick<MarketSpec, "start" | "end">): string {
  return `${spec.start}|${spec.end}`;
}

export function triggerLabel(tenths: number): string {
  const mm = tenths / 10;
  return Number.isInteger(mm) ? String(mm) : mm.toFixed(1);
}

function moneyLabel(raw: number): string {
  return (raw / 1e6).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function remain(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

/** Time until the chain stops trading. Uses the catalog end timestamp, not a separate clock. */
export function countdownCopy(spec: MarketSpec, now: number): string | null {
  if (spec.endTs <= now) return null;
  return `Settles in ${remain(spec.endTs - now)}`;
}

export function presentMarket(spec: MarketSpec, state: MarketAccount | undefined, loaded: boolean, now: number): MarketFace {
  if (!state) {
    return loaded
      ? { tone: "closed", label: "Unavailable", detail: "This market did not load from Devnet.", countdown: null, tradable: false }
      : { tone: "closed", label: "Reading", detail: "Reading Devnet…", countdown: null, tradable: false };
  }
  const chain = marketState(state, now);
  if (chain.resolved) {
    const label = chain.winner === "yes" ? "Settled · Yes" : chain.winner === "no" ? "Settled · No" : "Settled";
    return { tone: "closed", label, detail: label, countdown: null, tradable: false };
  }
  if (chain.expired) return { tone: "closed", label: "Closed", detail: awaitingLabel(spec), countdown: null, tradable: false };
  const countdown = countdownCopy(spec, now);
  return { tone: "live", label: "Live", detail: countdown ?? "Live", countdown, tradable: true };
}

export function premiumForPayout(state: MarketAccount, direction: Side, now?: number, targetOut = LOT_PAYOUT_RAW): { premiumRaw: number; out: number; multiple: string } | null {
  const face = marketState(state, now);
  if (face.resolved || face.expired) return null;
  const maxIn = 100_000_000_000;
  const tryQuote = (amount: number) => {
    if (!Number.isSafeInteger(amount) || amount <= 0) return null;
    try { return quote(state, direction, amount, now); } catch { return null; }
  };
  let hi = 1_000_000;
  let probed = tryQuote(hi);
  while (!probed && hi < maxIn) {
    const nextHi = Math.min(hi * 2, maxIn);
    if (nextHi === hi) break;
    hi = nextHi;
    probed = tryQuote(hi);
  }
  if (!probed) return null;
  while (probed.out < targetOut && hi < maxIn) {
    const nextHi = Math.min(hi * 2, maxIn);
    if (nextHi === hi) break;
    const next = tryQuote(nextHi);
    if (!next) break;
    hi = nextHi;
    probed = next;
  }
  if (probed.out < targetOut) return null;
  let lo = 1;
  let best = hi;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const got = tryQuote(mid);
    if (got && got.out >= targetOut) { best = mid; hi = mid - 1; }
    else lo = mid + 1;
  }
  const final = tryQuote(best);
  if (!final || final.out < targetOut || best <= 0) return null;
  const tenths = Math.floor((targetOut * 10) / best);
  return { premiumRaw: best, out: final.out, multiple: `${Math.floor(tenths / 10)}.${tenths % 10}×` };
}

function combine(faces: MarketFace[]): { tone: ChipTone; status: string } {
  if (faces.some((face) => face.tone === "live")) return { tone: "live", status: "Live" };
  if (faces.some((face) => face.label === "Reading")) return { tone: "closed", status: "Reading" };
  if (faces.some((face) => face.label === "Unavailable")) return { tone: "closed", status: "Unavailable" };
  return { tone: "closed", status: "Closed" };
}

export function suggestAddress(entries: CatalogEntries, now: number, city?: string, states: Record<string, MarketAccount | undefined> = {}): string {
  const names = orderCities(Object.values(entries).map((entry) => entry.spec.city));
  const chosen = city && names.includes(city) ? city : names[0];
  const mine = Object.entries(entries).filter(([, entry]) => entry.spec.city === chosen);
  const usable = mine.filter(([address, entry]) => {
    const state = states[address];
    if (state) {
      const chain = marketState(state, now);
      return !chain.resolved && !chain.expired;
    }
    return entry.spec.endTs > now;
  });
  const pool = (usable.length ? usable : mine).sort((a, b) => a[1].spec.endTs - b[1].spec.endTs || a[1].spec.thresholdTenths - b[1].spec.thresholdTenths);
  if (!pool[0]) throw Error("Catalog has no markets");
  return pool[0][0];
}

function strikeRow(address: string, spec: MarketSpec, state: MarketAccount | undefined, loaded: boolean, now: number, side: Side, selected: boolean): StrikeRow {
  const face = presentMarket(spec, state, loaded, now);
  const priced = face.tradable && state ? premiumForPayout(state, side, now) : null;
  const peril = specPeril(spec);
  const metric = spec.thresholdTenths / 10;
  return {
    address, trigger: peril === "rain" ? `${triggerLabel(spec.thresholdTenths)} mm` : formatTrigger(spec.city, peril, metric).label, triggerMm: metric,
    kind: peril === "rain" ? (spec.source === "eccc" ? "Precipitation" : "Rain") : perilLabel(peril),
    window: pmWindowLabel(spec), station: spec.stationName, chance: face.tradable && state ? chance(state, side, now) : "—",
    price: priced ? moneyLabel(priced.premiumRaw) : "—", multiple: priced ? priced.multiple : "—",
    tone: face.tone, status: face.label, detail: face.detail, countdown: face.countdown, tradable: face.tradable, selected,
  };
}

export function demoView(input: {
  entries: CatalogEntries;
  states: Record<string, MarketAccount | undefined>;
  loaded: boolean;
  city: string | null;
  peril: PerilId;
  placeholder: TenorId | null;
  selected: string | null;
  side: Side;
  now: number;
}): DemoView {
  const names = orderCities(Object.values(input.entries).map((entry) => entry.spec.city));
  if (!names.length) throw Error("Catalog has no markets");
  const city = input.city && names.includes(input.city) ? input.city : names[0];
  const inCity = Object.entries(input.entries).filter(([, entry]) => entry.spec.city === city);
  const forPeril = (id: PerilId) => inCity.filter(([, entry]) => specPeril(entry.spec) === id);
  const perils = PERIL_ORDER.map((id) => {
    const label = PERILS.find((peril) => peril.id === id)?.label ?? id;
    const rows = forPeril(id);
    if (!rows.length) return { id, label, tone: "soon" as const, status: "Soon" };
    const chip = combine(rows.map(([address, entry]) => presentMarket(entry.spec, input.states[address], input.loaded, input.now)));
    return { id, label, tone: chip.tone, status: chip.tone === "live" ? "Live" : chip.status };
  });
  const perilRows = forPeril(input.peril);
  const proposed = perilRows.length ? [] : proposedFor(city, input.peril);
  const groups = new Map<string, [string, { spec: MarketSpec }][]>();
  for (const row of perilRows) {
    const key = expiryKey(row[1].spec);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const expiries: ExpiryChip[] = [...groups.entries()].map(([key, rows]) => {
    const spec = rows[0][1].spec;
    const groupFaces = rows.map(([address, entry]) => presentMarket(entry.spec, input.states[address], input.loaded, input.now));
    const chip = combine(groupFaces);
    const countdown = groupFaces.find((face) => face.countdown)?.countdown ?? null;
    return { key, label: `${pmWindowLabel(spec)} · ${tenorForSpec(spec) === "monthly" ? "M" : "W"}`, tenor: tenorForSpec(spec), tone: chip.tone, status: chip.status, countdown, placeholder: false };
  }).sort((a, b) => a.key.localeCompare(b.key) || a.label.localeCompare(b.label));
  expiries.sort((a, b) => {
    const ae = groups.get(a.key)?.[0][1].spec.endTs ?? 0;
    const be = groups.get(b.key)?.[0][1].spec.endTs ?? 0;
    return ae - be;
  });
  const selectedSpec = input.selected ? input.entries[input.selected]?.spec : undefined;
  const selectedMatches = !!selectedSpec && selectedSpec.city === city && specPeril(selectedSpec) === input.peril;
  const selectedKey = input.placeholder ? `soon:${input.placeholder}` : selectedMatches ? expiryKey(selectedSpec) : expiries.find((chip) => !chip.placeholder && chip.tone === "live")?.key ?? expiries.find((chip) => !chip.placeholder)?.key ?? null;
  const active = expiries.find((chip) => chip.key === selectedKey) ?? null;
  const soon = proposed.length
    ? { title: "Soon", body: OPENS_SOON_NOTE }
    : active?.placeholder && active.tenor ? { title: "Soon", body: tenorSoonCopy(active.tenor, city) }
    : null;
  const ladder = proposed.length
    ? proposed.map((spec) => ({
      ...strikeRow(`proposed:${spec.peril}:${spec.thresholdTenths}`, spec, undefined, true, input.now, input.side, false),
      chance: "—", price: "—", multiple: "—", tone: "soon" as const, status: "Soon", detail: OPENS_SOON_NOTE, countdown: null, tradable: false,
    }))
    : soon || !active || active.placeholder ? [] : (groups.get(active.key) ?? [])
    .sort((a, b) => a[1].spec.thresholdTenths - b[1].spec.thresholdTenths)
    .map(([address, entry]) => strikeRow(address, entry.spec, input.states[address], input.loaded, input.now, input.side, address === input.selected));
  const hero = proposed.length ? (ladder[0] ?? null) : soon ? null : ladder.find((row) => row.selected) ?? ladder[0] ?? null;
  const cities = names.map((name) => {
    const rows = Object.entries(input.entries).filter(([, entry]) => entry.spec.city === name);
    const chip = combine(rows.map(([address, entry]) => presentMarket(entry.spec, input.states[address], input.loaded, input.now)));
    return { name, tone: chip.tone, status: chip.status, address: suggestAddress(input.entries, input.now, name, input.states) };
  });
  return { tagline: HERO_TAGLINE, devnetNote: DEVNET_NOTE, priceNote: PRICE_NOTE, city, peril: input.peril, cities, perils, expiries, expiryKey: active?.key ?? null, ladder, soon, hero };
}
