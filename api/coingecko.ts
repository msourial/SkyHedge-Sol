import type { IncomingMessage, ServerResponse } from "node:http";
import { coingeckoResponse, type CacheBox } from "../shared/coingecko/proxy.js";

const cache: CacheBox = { price: null, spark: null };

/** Same proxy as functions/api/coingecko.ts, for the repo's Vercel api/ routes. */
export default async function coingecko(req: IncomingMessage, res: ServerResponse) {
  const host = req.headers.host ?? "localhost";
  const url = new URL(req.url ?? "/", `http://${host}`);
  const result = await coingeckoResponse({
    method: req.method ?? "GET",
    origin: typeof req.headers.origin === "string" ? req.headers.origin : null,
    sparkline: url.searchParams.get("sparkline") === "1",
    apiKey: process.env.COINGECKO_DEMO_API_KEY,
    now: Date.now(),
    fetchImpl: fetch,
    cache,
  });
  res.writeHead(result.status, result.headers);
  res.end(result.body == null ? "" : JSON.stringify(result.body));
}
