import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import BN from "bn.js";
import type { MarketAccount } from "@pm-amm/sdk";
import { mobileListedMarkets } from "../../shared/pm-amm/client.ts";
import { quote, rawAmount } from "../../shared/pm-amm/trading.ts";
import { amountText, helperView, suggestionCard } from "./pm-amm/hedge-helper-view.ts";
import { parseHedgeRequest, suggestHedge } from "../../shared/pm-amm/hedge-helper.ts";

const now = new Date("2026-11-10T12:00:00Z"), seconds = now.getTime() / 1000;
const fixed = (n: number) => new BN(BigInt(Math.round(n * 2 ** 32)).toString()).shln(16);
const endTs = Date.parse("2026-12-13T00:00:00Z") / 1000;
const state = { endTs: new BN(endTs), lastAccrualTs: new BN(seconds), lZero: fixed(400e6 / 0.3989422804014327 / Math.sqrt(endTs - seconds)), reserveYes: fixed(400e6), reserveNo: fixed(400e6), resolved: false, winningSide: 0 } as MarketAccount;
const open = Object.fromEntries(Object.keys(mobileListedMarkets).map(a => [a, state]));
const find = (city: string, tenths: number) => Object.entries(mobileListedMarkets).find(([, e]) => e.spec.city === city && e.spec.thresholdTenths === tenths)?.[0];
const prompt = "I'm in Montreal, I want to hedge against snow from Dec 14 to Dec 16, max I can pay is 20";

describe("native hedge helper", () => {
  it("suggests the listed Montreal 10 mm market with the shared quote", () => {
    const view = helperView(prompt, mobileListedMarkets, open, now);
    assert.deepEqual(view.issues, []);
    const s = view.suggestion!;
    assert.ok(s, view.message);
    assert.equal(s.value.address, find("Montreal", 100));
    assert.equal(s.value.direction, "usdcToYes");
    assert.deepEqual(s.value.q, quote(state, "usdcToYes", rawAmount("20"), seconds));
    assert.equal(rawAmount(s.amount), s.value.q.amount);
    assert.match(s.reason, /rain plus melted snow/);
    assert.equal(view.closest.length, 0);
    assert.deepEqual(view.parsed.map(r => r.label), ["Location", "Weather risk", "Dates", "Strike", "Budget"]);
    assert.equal(view.parsed[2].value, "Dec 14–16");
  });
  it("never suggests a trade without live Devnet state", () => {
    const view = helperView(prompt, mobileListedMarkets, {}, now);
    assert.equal(view.suggestion, undefined);
    assert.ok(view.closest.every(c => c.status === "Live state unavailable"));
  });
  it("offers only real listed markets when the requested strike does not exist", () => {
    const view = helperView("Montreal snow over 25 mm Dec 14 to Dec 16 budget 20", mobileListedMarkets, open, now);
    assert.equal(view.suggestion, undefined);
    assert.ok(view.closest.length > 0);
    for (const c of view.closest) assert.ok(c.key in mobileListedMarkets);
  });
  it("recognizes Dallas, heat, and an imperial strike, then names a listed market", () => {
    const when = new Date("2026-12-05T12:00:00Z");
    const parsed = parseHedgeRequest("Dallas heat over 100F next week, budget 20 mUSDC", mobileListedMarkets, when);
    assert.deepEqual(parsed.issues, []);
    assert.equal(parsed.request.location, "Dallas");
    assert.equal(parsed.request.riskType, "heat");
    assert.equal(parsed.request.strikeLabel, "100°F");
    assert.equal(parsed.request.maxPay, "20");
    const result = suggestHedge("Dallas heat over 100F next week, budget 20 mUSDC", mobileListedMarkets, open, when);
    assert.equal(result.suggestion, undefined);
    assert.match(result.message, /Dallas has no listed market for heat/);
    assert.match(result.message, /Nearest listed market:/);
    assert.equal(parseHedgeRequest("Chicago wind 30 mph next week budget 20", mobileListedMarkets, when).request.riskType, "wind");
    assert.equal(parseHedgeRequest("Chicago wind 30 mph next week budget 20", mobileListedMarkets, when).request.strikeLabel, "30 mph");
    assert.equal(parseHedgeRequest("New York rain over 0.39 in from Dec 8 to Dec 9, budget 20", mobileListedMarkets, when).request.thresholdTenths, 99);
    assert.equal(parseHedgeRequest("Miami cold below 32F next week budget 20", mobileListedMarkets, when).request.riskType, "cold");
  });
  it("asks for missing fields instead of guessing", () => {
    const view = helperView("hedge against rain", mobileListedMarkets, open, now);
    assert.equal(view.suggestion, undefined);
    assert.ok(view.issues.includes("Add a location."));
    assert.ok(view.issues.includes("Add a budget in mUSDC."));
  });
  it("shows an estimated share count at two decimals", () => {
    const card = suggestionCard({
      address: "x", market: { name: "RAIN:x", spec: { city: "New York", start: "2026-12-08", end: "2026-12-09", thresholdTenths: 100, endTs: 1 } },
      direction: "usdcToYes", q: { amount: 20_000_000, out: 38_090_554, fee: 400_000 } as never, reason: "",
    });
    assert.equal(card.rows.find((row) => row.label === "Shares (estimate)")?.value, "38.09 Yes");
  });
  it("amount text round-trips the quoted raw input", () => {
    assert.equal(amountText(20_000_000), "20");
    assert.equal(amountText(19_999_999), "19.999999");
    assert.equal(amountText(1_500_000), "1.5");
  });
  it("helper copy avoids banned words and states it is rule-based", () => {
    const src = ["src/pm-amm/HedgeHelper.tsx", "src/pm-amm/hedge-helper-view.ts"].map(f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8")).join("\n");
    assert.doesNotMatch(src, new RegExp(["insur", "ance"].join(""), "i"));
    assert.match(src, /no AI service/);
  });
});
