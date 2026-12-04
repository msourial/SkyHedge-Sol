import catalogJson from "../shared/pm-amm/markets.devnet.json";
import type {MarketSpec} from "../shared/pm-amm/spec";
import {previewFromUrl} from "../shared/pm-amm/share-preview";
import {injectSharePreview} from "../shared/pm-amm/share-preview";

/** Serve the SPA shell on the demo host only. Other hosts fall through to static assets unless the URL is a hedge share. */
const DEMO_HOST = /^(?:[a-z0-9-]+\.)?skyhedge-demo\.pages\.dev$|^skyhedge\.app$/i;
const catalog = catalogJson as Record<string, {spec: MarketSpec; hidden?: boolean}>;

type PagesContext = {
  request: Request;
  env: { ASSETS: { fetch: (input: Request | URL | string) => Promise<Response> } };
  next: () => Promise<Response>;
};

export async function serveDemoSpaShell(context: PagesContext): Promise<Response> {
  const url = new URL(context.request.url);
  const preview = previewFromUrl(url, catalog);
  if (!DEMO_HOST.test(url.hostname) && !preview) {
    return context.next();
  }
  const asset = await context.env.ASSETS.fetch(new URL("/index.html", url.origin));
  if (!preview) return new Response(asset.body, { status: 200, headers: asset.headers });
  const html = injectSharePreview(await asset.text(), preview);
  const headers = new Headers(asset.headers);
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("cache-control", "no-store");
  return new Response(html, { status: 200, headers });
}
