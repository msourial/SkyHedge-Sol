import { test } from "node:test";
import assert from "node:assert/strict";
import { days, type MarketSpec } from "./spec.ts";
import { evaluate } from "./noaa.ts";
import { evaluateEccc } from "./eccc.ts";
import type { PmPeril } from "./peril.ts";

const base: MarketSpec = {
  city: "New York", station: "USW00094728", stationName: "NY CITY CNTRL PARK",
  timeZone: "America/New_York", start: "2026-12-07", end: "2026-12-08", thresholdTenths: 10, endTs: 1796601600,
};

function spec(peril: PmPeril, thresholdTenths: number, source?: "eccc"): MarketSpec {
  return { ...base, peril, thresholdTenths, ...(source ? { source, station: "6158731" } : {}) };
}

function noaa(field: string, values: string[], threshold: number, peril: PmPeril) {
  const dates = days(base);
  const rows = values.map((value, i) => ({
    STATION: base.station,
    DATE: dates[i],
    [field]: value,
    [`${field}_ATTRIBUTES`]: ",,1,2400",
  }));
  return evaluate(spec(peril, threshold), rows);
}

test("snow sums millimetres into centimetre tenths and settles at or above", () => {
  assert.equal(noaa("SNOW", ["20.0", "30.0"], 50, "snow").outcome, "yes");
  assert.equal(noaa("SNOW", ["20.0", "30.0"], 50, "snow").totalTenths, 50);
  assert.equal(noaa("SNOW", ["20.0", "30.0"], 51, "snow").outcome, "no");
});

test("wind takes the max gust and converts metres per second to km/h tenths", () => {
  assert.equal(noaa("WSF5", ["10.0", "20.0"], 720, "wind").outcome, "yes");
  assert.equal(noaa("WSF5", ["10.0", "20.0"], 720, "wind").totalTenths, 720);
  assert.equal(noaa("WSF5", ["10.0", "20.0"], 721, "wind").outcome, "no");
});

test("heat uses the max temperature at or above", () => {
  assert.equal(noaa("TMAX", ["10.0", "15.6"], 156, "heat").outcome, "yes");
  assert.equal(noaa("TMAX", ["10.0", "15.6"], 157, "heat").outcome, "no");
});

test("cold uses the min temperature at or below", () => {
  assert.equal(noaa("TMIN", ["0.0", "-3.9"], -39, "cold").outcome, "yes");
  assert.equal(noaa("TMIN", ["0.0", "-3.9"], -40, "cold").outcome, "no");
});

function eccc(field: string, values: number[], threshold: number, peril: PmPeril) {
  const dates = days(base);
  const features = values.map((value, i) => ({
    properties: {
      CLIMATE_IDENTIFIER: "6158731",
      LOCAL_DATE: dates[i],
      [field]: value,
      [`${field}_FLAG`]: "",
    },
  }));
  return evaluateEccc(spec(peril, threshold, "eccc"), { features });
}

test("ECCC snow, gust, heat, and cold use the matching reader", () => {
  assert.equal(eccc("TOTAL_SNOW", [2, 3], 50, "snow").outcome, "yes");
  assert.equal(eccc("TOTAL_SNOW", [2, 3], 51, "snow").outcome, "no");
  assert.equal(eccc("SPD_OF_MAX_GUST", [40, 60], 600, "wind").totalTenths, 600);
  assert.equal(eccc("SPD_OF_MAX_GUST", [40, 60], 601, "wind").outcome, "no");
  assert.equal(eccc("MAX_TEMPERATURE", [10, 15.6], 156, "heat").outcome, "yes");
  assert.equal(eccc("MIN_TEMPERATURE", [0, -3.9], -39, "cold").outcome, "yes");
  assert.equal(eccc("MIN_TEMPERATURE", [0, -3.9], -40, "cold").outcome, "no");
});
