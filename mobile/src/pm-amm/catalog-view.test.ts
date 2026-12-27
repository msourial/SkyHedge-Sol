import { test } from "node:test";
import assert from "node:assert/strict";
import BN from "bn.js";
import type { MarketAccount } from "@pm-amm/sdk";
import { mobileListedMarkets } from "../../../shared/pm-amm/client.ts";
import { chance } from "./view.ts";
import { C } from "../../../shared/storm-glass.ts";
import {
  chipColor, countdownCopy, demoView, orderCities, premiumForPayout, presentMarket, statusTone, suggestAddress, tenorForSpec, triggerLabel,
} from "./catalog-view.ts";
import type { CatalogEntries } from "./catalog-view.ts";
import type { MarketSpec } from "../../../shared/pm-amm/spec.ts";
import { proposedFor } from "../../../shared/pm-amm/proposed-perils.ts";

const NOW = 1796416200; // 2026-12-04T20:30:00Z
const DEADLINE = 1796763600; // 2026-12-08T21:00:00Z
const fixed = (n: number) => new BN(BigInt(Math.round(n * 2 ** 32)).toString()).shln(16);

function stateFor(spec: MarketSpec, now: number, patch: Partial<MarketAccount> = {}): MarketAccount {
  const seconds = Math.max(spec.endTs - now, 1);
  return {
    endTs: new BN(spec.endTs), lastAccrualTs: new BN(now),
    lZero: fixed(100e6 / 0.3989422804014327 / Math.sqrt(seconds)),
    reserveYes: fixed(70e6), reserveNo: fixed(120e6), resolved: false, winningSide: 0, ...patch,
  } as MarketAccount;
}

const entries = mobileListedMarkets as CatalogEntries;

test("cities lead with New York and Toronto and do not invent Dallas or Dubai", () => {
  const names = orderCities(Object.values(entries).map((entry) => entry.spec.city));
  assert.deepEqual(names, ["New York", "Toronto", "Montreal"]);
  assert.ok(!names.includes("Chicago") && !names.includes("Dallas") && !names.includes("Dubai") && !names.includes("Seattle") && !names.includes("Miami"));
  assert.deepEqual(orderCities(["Montreal", "Dallas", "Toronto", "New York"]), ["New York", "Toronto", "Dallas", "Montreal"]);
});

test("wind, heat and cold show a soon ladder while live NYC snow uses catalog markets", () => {
  const view = demoView({ entries, states: {}, loaded: true, city: "New York", peril: "wind", placeholder: null, selected: null, side: "usdcToYes", now: NOW });
  assert.deepEqual(view.perils.map((peril) => peril.id), ["rain", "wind", "snow", "heat", "cold"]);
  assert.equal(view.perils.find((peril) => peril.id === "rain")?.tone, "closed");
  assert.equal(view.perils.find((peril) => peril.id === "snow")?.tone, "closed");
  const snowEntry = Object.entries(entries).find(([, e]) => e.spec.city === "New York" && e.spec.peril === "snow");
  assert.ok(snowEntry, "New York snow should have a catalog market");
  const liveSnow = demoView({
    entries, states: { [snowEntry[0]]: stateFor(snowEntry[1].spec, NOW) }, loaded: true, city: "New York",
    peril: "snow", placeholder: null, selected: snowEntry[0], side: "usdcToYes", now: NOW,
  });
  assert.equal(liveSnow.perils.find((peril) => peril.id === "snow")?.tone, "live");
  assert.equal(liveSnow.soon, null);
  for (const id of ["wind", "heat", "cold"] as const) {
    const screen = demoView({ entries, states: {}, loaded: true, city: "New York", peril: id, placeholder: null, selected: null, side: "usdcToYes", now: NOW });
    assert.equal(screen.perils.find((peril) => peril.id === id)?.tone, "soon");
    assert.equal(screen.perils.find((peril) => peril.id === id)?.status, "Soon");
    assert.equal(screen.soon?.body, "Opens soon on Devnet");
    assert.equal(screen.ladder.length, proposedFor("New York", id).length);
    for (const row of screen.ladder) {
      assert.equal(row.chance, "—");
      assert.equal(row.price, "—");
      assert.equal(row.multiple, "—");
      assert.equal(row.tradable, false);
      assert.equal(row.detail, "Opens soon on Devnet");
      assert.equal(row.tone, "soon");
    }
  }
  const wind = proposedFor("New York", "wind")[0];
  const address = "WindMarket111111111111111111111111111111";
  const withWind: CatalogEntries = { ...entries, [address]: { spec: wind } };
  const live = demoView({
    entries: withWind, states: { [address]: stateFor(wind, NOW) }, loaded: true, city: "New York",
    peril: "wind", placeholder: null, selected: address, side: "usdcToYes", now: NOW,
  });
  assert.equal(live.perils.find((peril) => peril.id === "wind")?.tone, "live");
  assert.equal(live.perils.find((peril) => peril.id === "wind")?.status, "Live");
  assert.equal(chipColor("live"), C.mint);
  assert.equal(live.soon, null);
  const row = live.ladder.find((item) => item.address === address);
  assert.equal(row?.tradable, true);
  assert.notEqual(row?.chance, "—");
  const closed = demoView({
    entries: withWind, states: { [address]: stateFor(wind, wind.endTs, { resolved: false }) }, loaded: true, city: "New York",
    peril: "wind", placeholder: null, selected: address, side: "usdcToYes", now: wind.endTs,
  });
  assert.equal(closed.perils.find((peril) => peril.id === "wind")?.tone, "closed");
  assert.equal(chipColor("closed"), C.dryText);
});

test("market status uses green only while trading is open", () => {
  assert.equal(statusTone("Trading open"), "live");
  assert.equal(statusTone("Live"), "live");
  assert.equal(statusTone("Soon"), "soon");
  assert.equal(statusTone("Trading closed"), "closed");
  assert.equal(statusTone("Settled"), "closed");
  assert.equal(chipColor(statusTone("Trading open")), C.mint);
  assert.equal(chipColor(statusTone("Soon")), C.amber);
  assert.equal(chipColor(statusTone("Trading closed")), C.dryText);
});

test("green is only the live chip color", () => {
  assert.equal(chipColor("live"), C.mint);
  assert.notEqual(chipColor("soon"), C.mint);
  assert.notEqual(chipColor("closed"), C.mint);
  assert.equal(chipColor("soon"), C.amber);
  assert.equal(chipColor("closed"), C.dryText);
});

test("short catalog windows count down while trading and close at endTs", () => {
  const spec: MarketSpec = {
    city: "Toronto", station: "CA006158731", stationName: "TORONTO CITY", timeZone: "America/Toronto",
    start: "2026-12-05", end: "2026-12-06", thresholdTenths: 100, endTs: NOW + 36 * 3600,
  };
  const address = "SynthShortWindowCountdown11111111111111111";
  const withEarly: CatalogEntries = { ...entries, [address]: { spec } };
  const open = presentMarket(spec, stateFor(spec, NOW), true, NOW);
  assert.equal(open.tone, "live");
  assert.match(open.countdown ?? "", /settles in \d/i);
  const closed = presentMarket(spec, stateFor(spec, spec.endTs), true, spec.endTs);
  assert.equal(closed.tone, "closed");
  assert.equal(closed.label, "Closed");
  assert.equal(closed.tradable, false);
  const settled = presentMarket(spec, stateFor(spec, NOW, { resolved: true, winningSide: 1 }), true, NOW);
  assert.equal(settled.label, "Settled · Yes");
  assert.equal(settled.tone, "closed");
  const view = demoView({
    entries: withEarly, states: { [address]: stateFor(spec, NOW) }, loaded: true, city: "Toronto",
    peril: "rain", placeholder: null, selected: address, side: "usdcToYes", now: NOW,
  });
  const chip = view.expiries.find((item) => item.key === `${spec.start}|${spec.end}`);
  assert.equal(chip?.tone, "live");
  assert.match(chip?.label ?? "", /· W$/);
  assert.match(view.hero?.countdown ?? "", /settles in/i);
});

test("New York defaults to the Dec 14-16 0.5 in market", () => {
  assert.equal(suggestAddress(entries, NOW), "3J5JG8XRJPNaHWEUjq78yz8oCdbQwWvN34DQJ3cpBYW4");
  assert.equal(entries["3J5JG8XRJPNaHWEUjq78yz8oCdbQwWvN34DQJ3cpBYW4"].spec.thresholdTenths, 127);
  assert.equal(entries["CHHaCqtcqe8i6NUM7WZdB2pfxn5fqEUx2b4DTq1RL3hS"], undefined);
});

test("a catalog entry that is not hardcoded still shows countdown and settle state", () => {
  const spec: MarketSpec = {
    city: "New York", station: "USW00094728", stationName: "NY CITY CNTRL PARK", timeZone: "America/New_York",
    start: "2026-12-05", end: "2026-12-06", thresholdTenths: 20, endTs: NOW + 36 * 3600,
  };
  const address = "SynthShortWindow111111111111111111111111111";
  const withSynth: CatalogEntries = { ...entries, [address]: { spec } };
  const trading = demoView({
    entries: withSynth, states: { [address]: stateFor(spec, NOW) }, loaded: true, city: "New York",
    peril: "rain", placeholder: null, selected: address, side: "usdcToYes", now: NOW,
  });
  const row = trading.ladder.find((item) => item.address === address);
  assert.ok(row);
  assert.equal(row?.tone, "live");
  assert.equal(row?.trigger, "2 mm");
  assert.match(row?.countdown ?? "", /settles in 1d 12h/i);
  assert.equal(tenorForSpec(spec), "weekly");
  const after = presentMarket(spec, stateFor(spec, spec.endTs, { resolved: true, winningSide: 2 }), true, spec.endTs);
  assert.equal(after.label, "Settled · No");
  assert.equal(countdownCopy(spec, spec.endTs), null);
});

test("monthly with no markets is soon and weekly strikes use the shared quote", () => {
  const address = suggestAddress(entries, NOW);
  const spec = entries[address].spec;
  const state = stateFor(spec, NOW);
  const view = demoView({
    entries, states: { [address]: state }, loaded: true, city: spec.city, peril: "rain",
    placeholder: null, selected: address, side: "usdcToYes", now: NOW,
  });
  assert.equal(view.expiries.some((chip) => chip.placeholder), false);
  assert.equal(view.soon, null);
  const row = view.ladder.find((item) => item.address === address);
  const priced = premiumForPayout(state, "usdcToYes", NOW);
  assert.ok(priced);
  assert.equal(row?.chance, chance(state, "usdcToYes", NOW));
  assert.equal(row?.price, (priced!.premiumRaw / 1e6).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  assert.equal(row?.multiple, priced!.multiple);
  assert.notEqual(row?.price, "—");
  const monthly = demoView({ ...{ entries, states: { [address]: state }, loaded: true, city: spec.city, peril: "rain" as const, selected: address, side: "usdcToYes" as const, now: NOW }, placeholder: "monthly" });
  assert.equal(monthly.expiries.some((chip) => chip.placeholder || chip.label === "Monthly"), false);
});

test("unread markets stay grey and a 28-day window is monthly", () => {
  const view = demoView({ entries, states: {}, loaded: false, city: "Toronto", peril: "rain", placeholder: null, selected: null, side: "usdcToNo", now: NOW });
  assert.ok(view.perils.every((peril) => peril.tone !== "live"));
  assert.equal(view.cities.find((city) => city.name === "Toronto")?.status, "Reading");
  const monthly: MarketSpec = { ...entries[Object.keys(entries)[0]].spec, start: "2026-12-01", end: "2026-12-28", endTs: NOW + 40 * 86400 };
  assert.equal(tenorForSpec(monthly), "monthly");
  assert.equal(triggerLabel(15), "1.5");
  assert.equal(triggerLabel(100), "10");
});
