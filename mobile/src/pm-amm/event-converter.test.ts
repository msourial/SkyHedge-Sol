import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { mobileListedMarkets } from "../../../shared/pm-amm/client.ts";
import { eventConverterDates, formatEventDateRange } from "./event-converter.ts";

test("EventConverter date range derives dynamically from the active market window", () => {
  const dec28Snow = mobileListedMarkets["4hKvvU1YHoSR1bfCn8qdKm7biCcWG5SN95v4DjMTFDN3"];
  assert.ok(dec28Snow, "Dec 28-30 NYC snow market should be listed");
  assert.equal(formatEventDateRange(dec28Snow.spec), "2026-12-28 – 2026-12-30");
  assert.equal(formatEventDateRange({ start: "2027-01-04", end: "2027-01-06" }), "2027-01-04 – 2027-01-06");
  assert.deepEqual(eventConverterDates("2026-12-28 – 2026-12-30"), ["2026-12-28 – 2026-12-30"]);
  assert.deepEqual(
    eventConverterDates("2026-12-28 – 2026-12-30", ["2026-12-28 – 2026-12-30", "2027-01-04 – 2027-01-06"]),
    ["2026-12-28 – 2026-12-30", "2027-01-04 – 2027-01-06"],
  );
});

test("EventConverter component contains no hardcoded stale Dec 21-23 date chip", () => {
  const source = readFileSync(new URL("./EventConverter.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /2026-12-21|2026-12-23/);
  assert.match(source, /eventConverterDates/);
});
