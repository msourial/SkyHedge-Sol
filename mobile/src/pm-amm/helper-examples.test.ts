import { test } from "node:test";
import assert from "node:assert/strict";
import BN from "bn.js";
import type { MarketAccount } from "@pm-amm/sdk";
import { catalog, mobileListedMarkets } from "../../../shared/pm-amm/client.ts";
import { suggestHedge } from "../../../shared/pm-amm/hedge-helper.ts";
import { formatTrigger } from "./display-units.ts";
import { helperExamples } from "./helper-examples.ts";

const now = new Date("2026-12-05T12:00:00Z");
const nowSec = Math.floor(now.getTime() / 1000);
const fixed = (n: number) => new BN(BigInt(Math.round(n * 2 ** 32)).toString()).shln(16);

function openState(endTs: number): MarketAccount {
  const seconds = Math.max(endTs - nowSec, 1);
  return { endTs: new BN(endTs), lastAccrualTs: new BN(nowSec), lZero: fixed(100e6 / 0.3989422804014327 / Math.sqrt(seconds)), reserveYes: fixed(70e6), reserveNo: fixed(120e6), resolved: false, winningSide: 0 } as MarketAccount;
}

test("New York chips use round inches from live markets and skip the October window", () => {
  const chips = helperExamples(mobileListedMarkets, "New York", nowSec).map((chip) => chip.text);
  assert.ok(chips.length >= 3 && chips.length <= 4);
  assert.ok(chips.some((text) => text === "New York rain Dec 14-16, budget 20 mUSDC"));
  assert.ok(chips.some((text) => text.includes("over 1 inch") && text.includes("Dec 14-16") && text.includes("budget 25 mUSDC")));
  assert.ok(chips.some((text) => text === "I'm running an outdoor event in New York Dec 14-16, what can I hedge?"));
  assert.ok(chips.every((text) => !text.includes("mm") && !text.includes("0.98") && !/Oct/.test(text)));
  assert.ok(chips.some((text) => /snow/i.test(text)));
  assert.ok(!chips.some((text) => /heat|wind|cold/.test(text)));
});

test("1 inch maps to the live 1 in New York market, ahead of the retired 0.98 in strike", () => {
  const states = Object.fromEntries(Object.entries(mobileListedMarkets).map(([address, entry]) => [address, openState(entry.spec.endTs)]));
  for (const prompt of ["New York rain over 1 inch Dec 14-16, budget 20 mUSDC", "New York rain over 1 in Dec 14-16, budget 20 mUSDC"]) {
    const result = suggestHedge(prompt, mobileListedMarkets, states, now);
    assert.equal(result.suggestion?.market.spec.thresholdTenths, 254, prompt);
    assert.equal(result.suggestion?.market.name, "RAIN:USW00094728:20261214-20261216:GE254:T1797224399");
  }
  assert.equal(formatTrigger("New York", "rain", 25.4).label, "1 in");
  assert.equal(formatTrigger("New York", "rain", 12.7).label, "0.5 in");
  assert.equal(formatTrigger("New York", "rain", 50.8).label, "2 in");
  assert.equal(mobileListedMarkets["isZb8kZ7LCrXj5sLgZwhGLFN3iSDrxD81xrTHp7ZnNs"], undefined);
  assert.equal(catalog["isZb8kZ7LCrXj5sLgZwhGLFN3iSDrxD81xrTHp7ZnNs"].hidden, true);
});

test("an exact inch strike beats a slack snap onto 25 mm", () => {
  const both = {
    retired: { name: "RAIN:retired", hidden: false, spec: { city: "New York", start: "2026-12-14", end: "2026-12-16", thresholdTenths: 250, endTs: 1797224399 } },
    live: { name: "RAIN:USW00094728:20261214-20261216:GE254:T1797224399", spec: { city: "New York", start: "2026-12-14", end: "2026-12-16", thresholdTenths: 254, endTs: 1797224399 } },
  };
  const states = { retired: openState(1797224399), live: openState(1797224399) };
  const result = suggestHedge("New York rain over 1 inch Dec 14 to Dec 16, budget 20 mUSDC", both, states, now);
  assert.equal(result.suggestion?.address, "live");
});

test("chips are hidden when the city has no open markets", () => {
  assert.deepEqual(helperExamples({}, "New York", nowSec), []);
  const past = Object.fromEntries(Object.entries(mobileListedMarkets).filter(([, entry]) => entry.spec.end < "2026-12-05"));
  assert.deepEqual(helperExamples(past, "New York", nowSec), []);
});
