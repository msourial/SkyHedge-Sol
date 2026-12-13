import { test } from "node:test";
import assert from "node:assert/strict";
import { sameStrike } from "./creation.ts";
import { isUsNonRoundInchRain } from "./round-inch.ts";
import { dryRunLines } from "../../scripts/pm-amm/create-perils.ts";
import { marketName, noaaUrl, validateSpec, type MarketSpec } from "./spec.ts";
import { proposedMarkets } from "./proposed-perils.ts";

const rain: MarketSpec = {
  city: "New York", station: "USW00094728", stationName: "NY CITY CNTRL PARK", timeZone: "America/New_York",
  start: "2026-12-07", end: "2026-12-08", thresholdTenths: 10, endTs: 1796601600,
};

test("omitted peril stays the existing rain market name", () => {
  assert.equal(marketName(rain), "RAIN:USW00094728:20261207-20261208:GE10:T1796601600");
  assert.equal(marketName({ ...rain, peril: "rain" }), marketName(rain));
  assert.match(noaaUrl(rain), /dataTypes=PRCP/);
  assert.throws(() => validateSpec({ ...rain, thresholdTenths: -10 }, 1794330000));
});

test("wind snow heat and cold use their own name, unit and comparison", () => {
  const wind: MarketSpec = { ...rain, peril: "wind", thresholdTenths: 600 };
  const cold: MarketSpec = { ...rain, peril: "cold", thresholdTenths: -50 };
  assert.match(marketName(wind), /^WIND:USW00094728:20261207-20261208:GE600:/);
  assert.match(marketName(cold), /:LE-50:T1796601600$/);
  assert.match(noaaUrl(wind), /dataTypes=WSF5/);
  assert.match(noaaUrl({ ...rain, peril: "snow" }), /dataTypes=SNOW/);
  assert.match(noaaUrl({ ...rain, peril: "heat" }), /dataTypes=TMAX/);
  assert.match(noaaUrl(cold), /dataTypes=TMIN/);
  validateSpec(cold, 1794330000);
  assert.equal(sameStrike(rain, wind), false);
  assert.equal(sameStrike(rain, { ...rain, peril: "rain" }), true);
  assert.equal(isUsNonRoundInchRain({ city: "New York", thresholdTenths: 600, peril: "wind" }), false);
  assert.equal(isUsNonRoundInchRain({ city: "New York", thresholdTenths: 100 }), true);
});

test("proposed triggers are marked, valid on 13 Dec 2026, and the dry run does not sign", () => {
  const now = Date.parse("2026-12-13T19:00:00Z") / 1000;
  const rows = proposedMarkets();
  assert.equal(rows.length, 36);
  assert.ok(rows.every((row) => row.proposed === true));
  const cities = new Set(rows.map((row) => row.spec.city));
  assert.deepEqual([...cities].sort(), ["Montreal", "New York", "Toronto"]);
  for (const row of rows) {
    assert.notEqual(row.spec.peril, "rain");
    validateSpec(row.spec, now);
    assert.match(marketName(row.spec), /^(WIND|SNOW|HEAT|COLD):/);
  }
  const lines = dryRunLines(now);
  assert.match(lines[0], /Dry run/);
  assert.equal(lines.filter((line) => line.includes("PROPOSED")).length, 36);
  assert.ok(lines.some((line) => line.includes("New York wind PROPOSED 60 km/h")));
  assert.ok(lines.some((line) => line.includes("Toronto snow PROPOSED 5 cm")));
  assert.ok(lines.some((line) => line.includes("Montreal heat PROPOSED 30°C")));
  assert.ok(lines.some((line) => line.includes("New York cold PROPOSED 0°C")));
  assert.ok(!lines.some((line) => /signature|sk-|api_key=/i.test(line)));
});
