import { test } from "node:test";
import assert from "node:assert/strict";
import { hedgeTotals, strikeSol, usdToSol } from "./convert.ts";
import { nearestCity } from "./cities.ts";
import { CACHE_MS, CHART_PATH, SIMPLE_PATH, coingeckoResponse, type CacheBox } from "./proxy.ts";

const priceBody = { solana: { usd: 200 }, "usd-coin": { usd: 1 } };

test("mUSDC converts to SOL at the live SOL/USD rate", () => {
  assert.equal(usdToSol(100, 200), 0.5);
  assert.throws(() => usdToSol(1, 0));
  const row = strikeSol(24_000_000, 200);
  assert.equal(row.cost, "0.12 SOL");
  assert.equal(row.payout, "0.50 SOL");
  assert.deepEqual(strikeSol(24_000_000, null), { cost: "—", payout: "—" });
  assert.deepEqual(strikeSol(null, 200), { cost: "—", payout: "—" });
  const hedge = hedgeTotals({ amountMusdc: 50, pricePer100Musdc: 24, solUsd: 200 });
  assert.equal(hedge.costMusdc, 12);
  assert.equal(hedge.payoutMusdc, 50);
  assert.equal(hedge.costSol, "0.06 SOL");
  assert.equal(hedge.payoutSol, "0.25 SOL");
  assert.equal(hedgeTotals({ amountMusdc: 50, pricePer100Musdc: null, solUsd: 200 }).costMusdc, null);
  assert.equal(hedgeTotals({ amountMusdc: 50, pricePer100Musdc: 24, solUsd: null }).costSol, "—");
});

test("nearest city is one of New York, Toronto, or Montreal", () => {
  assert.equal(nearestCity(40.78, -73.97), "New York");
  assert.equal(nearestCity(43.67, -79.63), "Toronto");
  assert.equal(nearestCity(45.47, -73.74), "Montreal");
  assert.throws(() => nearestCity(Number.NaN, 0));
});

test("proxy allowlist, cache, and offline errors hide the key", async () => {
  const seen: string[] = [];
  const fetchImpl: typeof fetch = async (url, init) => {
    const href = String(url);
    seen.push(href);
    assert.equal((init?.headers as Record<string, string>)["x-cg-demo-api-key"], "test-key");
    assert.ok(!href.includes("test-key"));
    if (href.endsWith(SIMPLE_PATH)) return new Response(JSON.stringify(priceBody), { status: 200 });
    if (href.endsWith(CHART_PATH)) return new Response(JSON.stringify({ prices: [[1, 190], [2, 200]] }), { status: 200 });
    throw Error("path not allowlisted");
  };
  const cache: CacheBox = { price: null, spark: null };
  const first = await coingeckoResponse({ method: "GET", sparkline: false, apiKey: "test-key", now: 1_000, fetchImpl, cache, origin: "https://skyhedge.app" });
  assert.equal(first.headers["access-control-allow-origin"], "https://skyhedge.app");
  assert.equal(first.headers.vary, "Origin");
  const second = await coingeckoResponse({ method: "GET", sparkline: false, apiKey: "test-key", now: 1_000 + CACHE_MS - 1, fetchImpl, cache });
  assert.equal(seen.length, 1);
  assert.equal(second.status, 200);
  assert.equal((second.body as { solUsd: number }).solUsd, 200);
  assert.ok(!JSON.stringify(first.body).includes("test-key"));
  await coingeckoResponse({ method: "GET", sparkline: false, apiKey: "test-key", now: 1_000 + CACHE_MS, fetchImpl, cache });
  assert.equal(seen.length, 2);
  const spark = await coingeckoResponse({ method: "GET", sparkline: true, apiKey: "test-key", now: 9_000, fetchImpl, cache });
  assert.deepEqual((spark.body as { sparkline: number[] }).sparkline, [190, 200]);
  assert.ok(seen.every((href) => href.endsWith(SIMPLE_PATH) || href.endsWith(CHART_PATH)));
  const missing = await coingeckoResponse({ method: "GET", sparkline: false, apiKey: "", now: 1, fetchImpl, cache: { price: null, spark: null } });
  assert.equal(missing.status, 503);
  const down = await coingeckoResponse({
    method: "GET", sparkline: false, apiKey: "test-key", now: 1, cache: { price: null, spark: null },
    fetchImpl: async () => new Response("no", { status: 500 }),
  });
  assert.equal(down.status, 502);
  assert.deepEqual(down.body, { error: "unavailable" });
  const blocked = await coingeckoResponse({ method: "GET", sparkline: false, apiKey: "test-key", now: 2_000, fetchImpl: async () => new Response(JSON.stringify(priceBody), { status: 200 }), cache: { price: null, spark: null }, origin: "https://evil.example" });
  assert.equal(blocked.headers["access-control-allow-origin"], undefined);
  assert.equal(blocked.headers.vary, "Origin");
});

test("proxy CORS allows the Long Tail preview and skyhedge.pages.dev previews only", async () => {
  const acao = async (origin: string | null) => {
    const res = await coingeckoResponse({ method: "GET", sparkline: false, apiKey: "test-key", now: 1_000, fetchImpl: async () => new Response(JSON.stringify(priceBody), { status: 200 }), cache: { price: null, spark: null }, origin });
    return res.headers["access-control-allow-origin"];
  };
  for (const ok of [
    "https://skyhedge.app",
    "https://www.skyhedge.app",
    "https://skyhedge.vercel.app",
    "https://long-tail-seeker-coingecko.skyhedge.pages.dev",
    "https://3c43394a.skyhedge.pages.dev",
  ]) assert.equal(await acao(ok), ok, ok);
  for (const bad of [
    null,
    "https://evil.example",
    "http://long-tail-seeker-coingecko.skyhedge.pages.dev",
    "https://skyhedge.pages.dev",
    "https://a.b.skyhedge.pages.dev",
    "https://evil.example.skyhedge.pages.dev",
    "https://long-tail-seeker-coingecko.skyhedge.pages.dev.evil.example",
    "https://long-tail-seeker-coingecko.skyhedge.pages.dev/",
    "https://long-tail-seeker-coingecko.skyhedge.pages.dev:443",
    "https://-bad.skyhedge.pages.dev",
    "https://LONG-TAIL.skyhedge.pages.dev",
    "https://xskyhedge.pages.dev",
  ]) assert.equal(await acao(bad), undefined, String(bad));
});
