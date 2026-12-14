/** Canonical public site for docs, OpenRouter referer, and MWA identity. */
export const PUBLIC_SITE_ORIGIN = "https://skyhedge.app";

/**
 * Browser origins allowed for CORS.
 * Keep the legacy Vercel alias so existing bookmarks and MapTiler allowlists keep working.
 */
export const ALLOWED_WEB_ORIGINS = [
  PUBLIC_SITE_ORIGIN,
  "https://www.skyhedge.app",
  "https://skyhedge.vercel.app",
] as const;

export type AllowedWebOrigin = (typeof ALLOWED_WEB_ORIGINS)[number];

export function isAllowedWebOrigin(origin: string | null | undefined): origin is AllowedWebOrigin {
  return !!origin && (ALLOWED_WEB_ORIGINS as readonly string[]).includes(origin);
}

/** Exact Cloudflare Pages preview alias for the Long Tail Seeker branch. */
export const LONG_TAIL_PREVIEW_ORIGIN = "https://long-tail-seeker-coingecko.skyhedge.pages.dev";

/**
 * One DNS label under skyhedge.pages.dev, https only, whole string.
 * The label is 1-63 chars of lowercase letters, digits and hyphens, and cannot start or end with a hyphen.
 */
const PAGES_PREVIEW_ORIGIN = /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.skyhedge\.pages\.dev$/;

/**
 * Origins allowed to read the CoinGecko proxy (/api/coingecko) from a browser.
 * The site origins plus this branch's Pages preview and other skyhedge.pages.dev previews.
 * Other server CORS (server/services/cors.ts, x402 quotes) keeps using isAllowedWebOrigin.
 */
export function isAllowedCoinGeckoOrigin(origin: string | null | undefined): origin is string {
  if (!origin) return false;
  return isAllowedWebOrigin(origin) || origin === LONG_TAIL_PREVIEW_ORIGIN || PAGES_PREVIEW_ORIGIN.test(origin);
}
