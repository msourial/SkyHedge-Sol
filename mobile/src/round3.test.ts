import assert from "node:assert/strict";
import { test } from "node:test";
import { coverGauge, forecastChip, purchaseState, payoutSteps, shouldShowMultipleTip, dismissMultipleTip, MULTIPLE_TIP_KEY, shortDate, windowDates, settlementDateLabel, PAYOUT_PRICING_NOTE } from "./round3.ts";
import { TransactionFailedError } from "./buy-phase.ts";
import { signFailure } from "./line-submit.ts";
import type { CoverProgress, ForecastEdge } from "./api.ts";
import { receiptModel } from "../../shared/ui-discovery.ts";
const receipt = { ...receiptModel({ address: "cover", market: "market", premiumPaid: "47000000", protectedAmount: "100000000", city: "New York", peril: "rain", triggerValue: 2, statusLabel: "Active" }, [], []), windowStart: "2026-11-02", windowEnd: "2026-11-09", unit: "mm" };
const now = Date.parse("2026-11-06");
const progress: CoverProgress = { state: "tracking", valueNative: 1.2, unit: "mm", observedThrough: "2026-11-04", daysReported: 3, daysTotal: 7, complete: false, source: "NOAA GHCN-Daily via CDO v2", fetchedAt: "2026-11-06" };
test("gauge never substitutes a final claim reading or a missing value with zero", () => {
  const g = coverGauge({ ...receipt, reading: 123 }, null, now);
  assert.equal(g.value, null); assert.equal(g.fraction, 0); assert.equal(g.reading, "Rain so far unavailable");
  assert.equal(coverGauge(receipt, { ...progress, valueNative: 0 }, now).reading, "0.0 of 2 mm");
  assert.equal(coverGauge({ ...receipt, peril: "wind", unit: "m/s" }, progress, now).value, null);
});
test("gauge maps start, tracking, hit, waiting, complete and settlement states", () => {
  assert.equal(coverGauge(receipt, null, Date.parse("2026-11-01")).state, "not_started");
  const g = coverGauge(receipt, progress, now);
  assert.equal(g.state, "tracking"); assert.equal(g.fraction, .6); assert.equal(g.daysLeft, 3); assert.equal(g.through, "NOAA through Nov\u00A04"); assert.equal(g.coverage, "3 of 7 days reported");
  assert.equal(coverGauge(receipt, { ...progress, valueNative: 2.6 }, now).state, "hit");
  assert.equal(coverGauge(receipt, progress, Date.parse("2026-11-10")).state, "ended_waiting");
  assert.equal(coverGauge(receipt, { ...progress, state: "complete", complete: true }, Date.parse("2026-11-10")).state, "complete");
  for (const [kind, state] of [["pending", "ready"], ["paid", "paid"], ["dry", "expired"], ["refunded", "refunded"]] as const) assert.equal(coverGauge({ ...receipt, kind }, progress, now).state, state);
  assert.equal(coverGauge({ ...receipt, peril: "snow", unit: "cm" }, { ...progress, valueNative: 12 }, now).value, 1.2);
});
test("edge visibility requires five points in either direction and an ensemble signal", () => {
  const edge = (probability: number): ForecastEdge => ({ historyProbability: .2, forecast: { probability } as ForecastEdge["forecast"] });
  assert.equal(forecastChip({ forecast: null, historyProbability: .2 }), null);
  assert.equal(forecastChip(edge(.249)), null); assert.equal(forecastChip(edge(.25))?.sign, "pos");
  assert.equal(forecastChip(edge(.15))?.sign, "neg"); assert.equal(forecastChip(edge(NaN)), null);
});
test("tip dismissal persists across new consumers using mocked app storage", async () => {
  const items = new Map<string, string>(), writes: string[] = [];
  const storage = { getItem: async (key: string) => items.get(key) ?? null, setItem: async (key: string, value: string) => { writes.push(key); items.set(key, value); } };
  assert.equal(await shouldShowMultipleTip(storage), true); await dismissMultipleTip(storage);
  assert.equal(await shouldShowMultipleTip({ ...storage }), false); assert.deepEqual(writes, [MULTIPLE_TIP_KEY]);
  assert.equal(await shouldShowMultipleTip({ ...storage, getItem: async () => { throw Error("unavailable"); } }), false);
});
test("purchase machine keeps approval on Protect and timeout pending, never confirms early", () => {
  assert.equal(purchaseState({ status: "review" }), "hidden");
  assert.equal(purchaseState({ status: "progress", step: "wallet" }), "hidden");
  for (const step of ["send", "confirm"] as const) assert.equal(purchaseState({ status: "progress", step }), "pending");
  assert.equal(purchaseState({ status: "success" }), "success");
  assert.equal(purchaseState({ status: "error", kind: "declined" }), "cancelled");
  assert.equal(purchaseState({ status: "error", kind: "unconfirmed" }, null, true), "still_confirming");
  assert.equal(purchaseState({ status: "error", kind: "other" }), "failed");
  assert.equal(purchaseState({ status: "error", kind: "already-covered" }), "hidden");
  const outcome = signFailure(new TransactionFailedError("Invalid market parameters (6001)", "signature", true), true);
  assert.equal(outcome.kind === "error" && outcome.error, "other");
});
test("payout explanation names wallet approval, data deadline and live amounts", () => {
  const text = payoutSteps({ station: "Central Park", peril: "rain", end: "Nov 9", pay: "47.00", payout: "100.00" }).map(s => `${s.title} ${s.body}`).join(" ");
  assert.match(text, /Collect with one tap/); assert.doesNotMatch(text, /automatic/i);
  assert.match(text, /approve one transaction in your wallet/); assert.match(text, /30 days of the data deadline/);
  assert.match(text, /Why you can trust the result/);
  assert.match(text, /threshold, window and station are fixed on chain before purchase/);
  assert.match(text, /fully collateralised for reserved payouts/);
  assert.match(text, /liquidity providers/);
  assert.match(text, /Solana Explorer \(Devnet\)/);
  assert.match(text, /trust SkyHedge’s settlement authority/);
  assert.match(text, /source-data hash/);
  assert.match(text, /oracle is on the roadmap, not live/);
  assert.match(text, /Anyone can then settle/);
  assert.match(text, /no observation is posted within 7 days/);
  assert.match(text, /open Wallet, tap Collect/);
  assert.doesNotMatch(text, /Settles on its own/);
  assert.match(PAYOUT_PRICING_NOTE, /forecast signal/);
  assert.match(text, /Central Park/); assert.match(text, /47.00/); assert.match(text, /100.00/);
});

test("window and settlement dates use UTC with readable missing-date copy", () => {
  assert.equal(windowDates("2026-10-22T00:00:00Z", "2026-10-29T00:00:00Z"), "Oct\u00A022\u00A0– Oct\u00A029");
  assert.equal(windowDates(null, "bad date"), "Window not available");
  assert.equal(windowDates("bad date", "2026-10-29"), "Until Oct\u00A029");
  assert.equal(windowDates("2026-10-22", null), "From Oct\u00A022");
  assert.equal(settlementDateLabel("2026-10-29T00:00:00Z"), "Oct\u00A029 (UTC)");
  assert.equal(settlementDateLabel("2026-10-28T23:00:00-04:00"), "Oct\u00A029 (UTC)");
  for (const iso of [null, undefined, "", "invalid"]) assert.equal(settlementDateLabel(iso), null);
  for (const end of [null, "", " ", "—", settlementDateLabel("invalid")]) {
    const title = payoutSteps({ station: "Central Park", peril: "rain", end, pay: "24.00", payout: "100.00" })[1].title;
    assert.equal(title, "Settled from NOAA data after the window ends");
    assert.doesNotMatch(title, /—|null|undefined/);
  }
});

test("dates keep month and day together and only allow a window break after the dash", () => {
  for (const iso of ["2026-10-26", "2026-11-02"]) {
    assert.match(shortDate(iso), /^[A-Za-z]+\u00A0\d+$/);
    assert.doesNotMatch(shortDate(iso), /[A-Za-z] [0-9]/);
  }
  const window = windowDates("2026-10-26", "2026-11-02");
  assert.equal(window, "Oct\u00A026\u00A0– Nov\u00A02");
  assert.deepEqual(window.split(" "), ["Oct\u00A026\u00A0–", "Nov\u00A02"]);
});
