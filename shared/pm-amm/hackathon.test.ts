import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chainStatus, countdownLabel, plannedStatus} from './market-status';
import {matchesCity, matchesPeril, perilEmptyCopy} from './market-browse';
import {formatBudget, hedgeSharePath, parseHedgeShare} from './share-link';
import {injectSharePreview, previewFromUrl, sharePreview} from './share-preview';
import {plannedShortWindow, shortWindowSpec} from './short-window';
import {localMidnight, marketName, observationEnd, validateSpec} from './spec';
import catalog from './markets.devnet.json';
import type {MarketSpec} from './spec';

const rain = {name: 'RAIN:USW00094728:20261208-20261209:GE100:T1', spec: {city: 'New York'}};
const prec = {name: 'PREC:7025251:20261214-20261216:GE100:T1', spec: {city: 'Montreal', source: 'eccc' as const}};

test('status chips reserve green for an open market', () => {
  assert.deepEqual(chainStatus(null), {kind: 'closed', label: 'Live state unavailable'});
  assert.deepEqual(chainStatus({resolved: true, expired: true}), {kind: 'closed', label: 'Settled'});
  assert.deepEqual(chainStatus({resolved: false, expired: true}), {kind: 'closed', label: 'Awaiting data'});
  assert.deepEqual(chainStatus({resolved: false, expired: false}), {kind: 'live', label: 'Trading open'});
  assert.equal(plannedStatus(200, 100).kind, 'soon');
  assert.equal(plannedStatus(100, 100).kind, 'closed');
});

test('countdown uses the trading close and stops at zero', () => {
  assert.equal(countdownLabel(1000 + 86400 + 3600, 1000), 'Trading closes in 1d 1h');
  assert.equal(countdownLabel(1000 + 3 * 3600 + 12 * 60, 1000), 'Trading closes in 3h 12m');
  assert.equal(countdownLabel(1000 + 45 * 60, 1000), 'Trading closes in 45m');
  assert.equal(countdownLabel(1000, 1000), 'Trading closed');
});

test('rain and snow share total precipitation; wind heat and cold match nothing listed', () => {
  assert.equal(matchesPeril(rain, 'rain'), true);
  assert.equal(matchesPeril(rain, 'snow'), false);
  assert.equal(matchesPeril(prec, 'rain'), true);
  assert.equal(matchesPeril(prec, 'snow'), true);
  assert.equal(matchesPeril(prec, 'wind'), false);
  assert.equal(matchesPeril(prec, 'heat'), false);
  assert.equal(matchesPeril(prec, 'cold'), false);
  assert.equal(matchesCity(rain, 'New York'), true);
  assert.equal(matchesCity(rain, 'Chicago'), false);
  assert.match(perilEmptyCopy('wind') ?? '', /wind/);
  assert.equal(perilEmptyCopy('rain'), null);
});

test('share links carry market side and budget only', () => {
  const market = 'CHHaCqtcqe8i6NUM7WZdB2pfxn5fqEUx2b4DTq1RL3hS';
  assert.equal(formatBudget(1123456), '1.123456');
  assert.equal(formatBudget(10_000_000), '10');
  const path = hedgeSharePath({market, side: 'no', budget: '1.123456'});
  const parsed = parseHedgeShare(path.split('?')[1] + '&wallet=secret&owner=secret');
  assert.deepEqual(parsed, {market, side: 'no', budget: '1.123456'});
  assert.equal(path.includes('wallet'), false);
  assert.equal(path.includes('secret'), false);
  assert.equal(parseHedgeShare('market=not-an-address&side=yes&budget=10'), null);
  assert.equal(parseHedgeShare(`market=${market}&side=maybe&budget=10`), null);
  assert.equal(parseHedgeShare(`market=${market}&side=yes&budget=0`), null);
  assert.equal(parseHedgeShare(`market=${market}&side=yes&budget=10.0000001`), null);
});

test('share preview names the hedge and does not invent a trade', () => {
  const market = 'CHHaCqtcqe8i6NUM7WZdB2pfxn5fqEUx2b4DTq1RL3hS';
  const spec = catalog[market as keyof typeof catalog].spec as MarketSpec;
  const preview = sharePreview({market, side: 'yes', budget: '10'}, spec, `https://skyhedge.app/app?market=${market}&side=yes&budget=10`);
  assert.match(preview.title, /Devnet/);
  assert.match(preview.title, /New York Yes/);
  assert.match(preview.description, /does not trade/);
  assert.doesNotMatch(`${preview.title} ${preview.description}`, new RegExp('insur' + 'ance', 'i'));
  const html = `<title>Old</title><meta name="description" content="Old" /><meta property="og:title" content="Old" /><meta property="og:description" content="Old" /><meta property="og:url" content="https://skyhedge.app/" /><meta name="twitter:title" content="Old" /><meta name="twitter:description" content="Old" />`;
  const next = injectSharePreview(html, preview);
  assert.match(next, new RegExp(`<title>${preview.title}</title>`));
  assert.match(next, /property="og:description" content="Review a Yes hedge/);
  const url = new URL(`https://skyhedge.app/app?market=${market}&side=yes&budget=10`);
  assert.equal(previewFromUrl(url, catalog as Record<string, {spec: MarketSpec; hidden?: boolean}>)?.title, preview.title);
  assert.equal(previewFromUrl(new URL('https://skyhedge.app/app?side=yes'), catalog as Record<string, {spec: MarketSpec}>), null);
});

test('Central Park short window closes before 5 Dec observations and can be checked before 8 Dec', () => {
  const spec = shortWindowSpec();
  assert.equal(spec.city, 'New York');
  assert.equal(spec.station, 'USW00094728');
  assert.equal(spec.start, '2026-12-05');
  assert.equal(spec.end, '2026-12-05');
  assert.equal(spec.thresholdTenths, 100);
  assert.equal(spec.endTs, localMidnight(spec.start, spec.timeZone) - 1);
  assert.equal(marketName(spec), 'RAIN:USW00094728:20261205-20261205:GE100:T1796446799');
  validateSpec(spec, Date.parse('2026-12-04T20:00:00Z') / 1000);
  assert.ok(observationEnd(spec) < Date.parse('2026-12-08T21:00:00Z') / 1000);
  assert.throws(() => validateSpec(spec, Date.parse('2026-12-05T04:55:00Z') / 1000), /600 seconds/);
  assert.ok(plannedShortWindow(catalog));
  assert.equal(plannedShortWindow({existing: {spec}}), null);
});
