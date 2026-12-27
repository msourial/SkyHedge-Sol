import { coingeckoResponse, type CacheBox } from "../../shared/coingecko/proxy.ts";

const cache: CacheBox = { price: null, spark: null };

type PagesContext = { request: Request; env: { COINGECKO_DEMO_API_KEY?: string } };

/** Cloudflare Pages Function. The Demo API key is read from the Pages env, not from the app. */
export async function onRequest(context: PagesContext): Promise<Response> {
  const url = new URL(context.request.url);
  const result = await coingeckoResponse({
    method: context.request.method,
    origin: context.request.headers.get("Origin"),
    sparkline: url.searchParams.get("sparkline") === "1",
    apiKey: context.env.COINGECKO_DEMO_API_KEY,
    now: Date.now(),
    fetchImpl: fetch,
    cache,
  });
  return new Response(result.body == null ? null : JSON.stringify(result.body), { status: result.status, headers: result.headers });
}
