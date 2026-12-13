import { test } from "node:test";
import assert from "node:assert/strict";
import { sameStrike } from "./creation.ts";
import { isUsNonRoundInchRain } from "./round-inch.ts";
import { dryRunLines } from "../../scripts/pm-amm/create-perils.ts";
import { marketName, noaaUrl, validateSpec, type MarketSpec } from "./spec.ts";
import { sidePhrase } from "./peril.ts";
import { demoMarkets, proposedFor, proposedMarkets, PROPOSED_WINDOW } from "./proposed-perils.ts";
import { localMidnight } from "./spec.ts";

const rain: MarketSpec = {
  city: "New York", station: "USW00094728", stationName: "NY CITY CNTRL PARK", timeZone: "America/New_York",
  start: "2026-12-07", end: "2026-12-08", thresholdTenths: 10, endTs: 1796601600,
};

test("cold Yes is at or below and cold No is above", () => {
  assert.equal(sidePhrase("cold", true), "at or below");
  assert.equal(sidePhrase("cold", false), "above");
  assert.equal(sidePhrase("snow", true), "at or above");
  assert.equal(sidePhrase("heat", false), "below");
});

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

test("Soon ladders stay on screen and the dry run lists only the New York snow demo", () => {
  const now = Date.parse("2026-12-13T23:05:00Z") / 1000;
  const rows = proposedMarkets();
  assert.equal(rows.length, 28);
  assert.ok(rows.every((row) => row.proposed === true && row.spec.start === PROPOSED_WINDOW.start && row.spec.end === PROPOSED_WINDOW.end));
  assert.deepEqual(proposedFor("New York", "wind").map((spec) => spec.thresholdTenths), [644]);
  assert.deepEqual(proposedFor("New York", "snow").map((spec) => spec.thresholdTenths), [51]);
  assert.deepEqual(proposedFor("New York", "heat").map((spec) => spec.thresholdTenths), [156]);
  assert.deepEqual(proposedFor("New York", "cold").map((spec) => spec.thresholdTenths), [-39]);
  assert.deepEqual(proposedFor("Toronto", "snow").map((spec) => spec.thresholdTenths), [50, 100, 150]);
  assert.deepEqual(proposedFor("Montreal", "heat").map((spec) => spec.thresholdTenths), [300, 320, 350]);
  const demo = demoMarkets();
  assert.equal(demo.length, 1);
  assert.equal(demo[0].spec.city, "New York");
  assert.equal(demo[0].spec.station, "USW00094728");
  assert.equal(demo[0].spec.peril, "snow");
  assert.equal(demo[0].spec.thresholdTenths, 51);
  for (const row of rows) validateSpec(row.spec, now);
  const lines = dryRunLines(now);
  assert.match(lines[0], /Dry run/);
  const listed = lines.filter((line) => line.includes("PROPOSED"));
  assert.equal(listed.length, 1);
  assert.match(listed[0], /New York snow PROPOSED 5\.1 cm \(US display 2 in\)/);
  assert.doesNotMatch(listed[0], /Toronto|Montreal|wind|heat|cold/);
  assert.ok(!lines.some((line) => /signature|sk-|api_key=/i.test(line)));
});

test("the 14-16 Dec rain window still passes validateSpec while more than 10 minutes remain", () => {
  const endTs = localMidnight("2026-12-14", "America/New_York") - 1;
  const spec: MarketSpec = {
    city: "New York", station: "USW00094728", stationName: "NY CITY CNTRL PARK", timeZone: "America/New_York",
    start: "2026-12-14", end: "2026-12-16", thresholdTenths: 50, endTs, peril: "snow",
  };
  assert.equal(new Date(endTs * 1000).toISOString(), "2026-12-14T04:59:59.000Z");
  validateSpec(spec, Date.parse("2026-12-13T23:05:00Z") / 1000);
  assert.throws(() => validateSpec(spec, endTs - 599), /Creation needs at least 600 seconds/);
});
