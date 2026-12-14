import { isAllowedCoinGeckoOrigin } from "../public-origins.ts";

export const CACHE_MS = 45_000;
export const SIMPLE_PATH = "/simple/price?ids=solana,usd-coin&vs_currencies=usd";
export const CHART_PATH = "/coins/solana/market_chart?vs_currency=usd&days=1";
const ORIGIN = "https://api.coingecko.com/api/v3";

export type Quote = { solUsd: number; usdCoinUsd: number; fetchedAt: number; sparkline?: number[] };
export type CacheBox = { price: { at: number; quote: Quote } | null; spark: { at: number; quote: Quote } | null };

export function corsHeaders(origin?: string | null, extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = {
    "access-control-allow-methods": "GET, OPTIONS",
    "access-control-allow-headers": "content-type",
    vary: "Origin",
    "cache-control": "public, max-age=45",
    ...extra,
  };
  if (isAllowedCoinGeckoOrigin(origin)) headers["access-control-allow-origin"] = origin;
  return headers;
}

function unavailable(status: number, origin?: string | null) {
  return { status, body: { error: "unavailable" }, headers: corsHeaders(origin, { "content-type": "application/json", "cache-control": "no-store" }) };
}

function readPrice(body: unknown): { solUsd: number; usdCoinUsd: number } {
  const row = body as { solana?: { usd?: unknown }; "usd-coin"?: { usd?: unknown } };
  const solUsd = row?.solana?.usd;
  const usdCoinUsd = row?.["usd-coin"]?.usd;
  if (typeof solUsd !== "number" || !Number.isFinite(solUsd) || solUsd <= 0) throw Error("bad price");
  if (typeof usdCoinUsd !== "number" || !Number.isFinite(usdCoinUsd) || usdCoinUsd <= 0) throw Error("bad price");
  return { solUsd, usdCoinUsd };
}

function readSpark(body: unknown): number[] | undefined {
  const prices = (body as { prices?: unknown }).prices;
  if (!Array.isArray(prices)) return undefined;
  const points = prices.slice(-48).map((row) => Array.isArray(row) ? Number(row[1]) : NaN).filter((n) => Number.isFinite(n) && n > 0);
  return points.length ? points : undefined;
}

async function cg(path: string, apiKey: string, fetchImpl: typeof fetch): Promise<unknown> {
  const response = await fetchImpl(ORIGIN + path, { headers: { accept: "application/json", "x-cg-demo-api-key": apiKey } });
  if (!response.ok) throw Error("upstream");
  return response.json();
}

/** Only the two allowlisted CoinGecko paths are requested. The key stays in the outbound header. */
export async function coingeckoResponse(input: {
  method: string;
  origin?: string | null;
  sparkline: boolean;
  apiKey: string | undefined;
  now: number;
  fetchImpl: typeof fetch;
  cache: CacheBox;
}): Promise<{ status: number; body: unknown; headers: Record<string, string> }> {
  if (input.method === "OPTIONS") return { status: 204, body: null, headers: corsHeaders(input.origin) };
  if (input.method !== "GET") return { status: 405, body: { error: "unavailable" }, headers: corsHeaders(input.origin, { "content-type": "application/json" }) };
  if (!input.apiKey) return unavailable(503, input.origin);
  const slot = input.sparkline ? input.cache.spark : input.cache.price;
  if (slot && input.now - slot.at < CACHE_MS) {
    return { status: 200, body: slot.quote, headers: corsHeaders(input.origin, { "content-type": "application/json" }) };
  }
  try {
    const price = readPrice(await cg(SIMPLE_PATH, input.apiKey, input.fetchImpl));
    const quote: Quote = { ...price, fetchedAt: input.now };
    if (input.sparkline) {
      try { quote.sparkline = readSpark(await cg(CHART_PATH, input.apiKey, input.fetchImpl)); } catch { /* price still stands */ }
    }
    const saved = { at: input.now, quote };
    if (input.sparkline) input.cache.spark = saved;
    else input.cache.price = saved;
    return { status: 200, body: quote, headers: corsHeaders(input.origin, { "content-type": "application/json" }) };
  } catch {
    return unavailable(502, input.origin);
  }
}
