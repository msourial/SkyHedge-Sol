import type {MarketSpec} from './spec';
import type {HedgeShare} from './share-link';
import {parseHedgeShare} from './share-link';

export interface SharePreview {
  title: string;
  description: string;
  url: string;
}

export function sharePreview(share: HedgeShare, spec: MarketSpec, pageUrl: string): SharePreview {
  const side = share.side === 'yes' ? 'Yes' : 'No';
  const strike = spec.thresholdTenths / 10;
  return {
    title: `SkyHedge Devnet · ${spec.city} ${side} · ${share.budget} mUSDC`,
    description: `Review a ${side} hedge on ${spec.city}, ${strike} mm, ${spec.start} to ${spec.end}. Budget ${share.budget} mUSDC. Devnet play money. Opening this link does not trade.`,
    url: pageUrl,
  };
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function setMeta(html: string, attr: 'property' | 'name', key: string, value: string): string {
  const pattern = new RegExp(`(<meta ${attr}="${key}" content=")[^"]*(")`);
  return html.replace(pattern, `$1${escapeAttr(value)}$2`);
}

/** Rewrites the existing social tags. Unknown markup is left alone. */
export function injectSharePreview(html: string, preview: SharePreview): string {
  let next = setMeta(html, 'property', 'og:title', preview.title);
  next = setMeta(next, 'property', 'og:description', preview.description);
  next = setMeta(next, 'property', 'og:url', preview.url);
  next = setMeta(next, 'name', 'twitter:title', preview.title);
  next = setMeta(next, 'name', 'twitter:description', preview.description);
  next = next.replace(/<title>[^<]*<\/title>/, `<title>${escapeAttr(preview.title)}</title>`);
  const description = next.match(/<meta name="description" content="[^"]*"\s*\/?>/);
  if (description) next = setMeta(next, 'name', 'description', preview.description);
  return next;
}

export function previewFromUrl(url: URL, catalog: Record<string, {spec: MarketSpec; hidden?: boolean}>): SharePreview | null {
  const share = parseHedgeShare(url.search);
  if (!share) return null;
  const entry = catalog[share.market];
  if (!entry || entry.hidden) return null;
  return sharePreview(share, entry.spec, url.toString());
}
