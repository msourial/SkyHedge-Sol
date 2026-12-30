import {test} from 'node:test';
import assert from 'node:assert/strict';
import catalogJson from './markets.devnet.json';
import type {HedgeCatalog} from './hedge-helper';
import {catalogContext, createRateLimiter, MAX_BUDGET_MUSDC, MAX_MESSAGES, parseChatBody, runHelperChat, soonLines, strikeText, systemPrompt, validateBudget, validateModelOutput} from './helper-chat';

const catalog = catalogJson as HedgeCatalog;
const now = new Date('2026-12-13T12:00:00Z');
const entries = catalogContext(catalog, Math.floor(now.getTime() / 1000));
const toronto10 = entries.find(e => e.id === 'toronto-rain-10-mm-2026-12-14')!;
const nycSnowLate = entries.find(e => e.id === 'new-york-snow-2-in-2026-12-28')!;
const okFetch = (payload: unknown, status = 200): typeof fetch => (async () => new Response(JSON.stringify({candidates: [{content: {parts: [{text: JSON.stringify(payload)}]}}]}), {status})) as typeof fetch;
const user = (text: string) => [{role: 'user' as const, text}];

test('catalog context lists the Markets list only, with peril, display units and status', () => {
  assert.ok(toronto10, 'Toronto 10 mm id present');
  assert.equal(toronto10.status, 'open');
  assert.equal(entries.some(e => e.city === 'Seattle' || e.city === 'Miami'), false);
  assert.equal(entries.some(e => e.id.endsWith('-demo')), false, 'historical demo is not on the Markets list');
  assert.equal(entries.some(e => e.city === 'Chicago'), false, 'US rain strikes that are not half-inch steps are not listed');
  assert.ok(nycSnowLate, 'Dec 28-30 NYC snow market is known');
  assert.equal(nycSnowLate.peril, 'snow');
  assert.equal(nycSnowLate.strike, '2 in');
  assert.equal(nycSnowLate.status, 'open');
  assert.equal(entries.find(e => e.id === 'new-york-rain-1-in-2026-12-14')?.strike, '1 in');
  assert.equal(entries.find(e => e.id === 'new-york-rain-0-5-in-2026-12-14')?.strike, '0.5 in');
  assert.equal(strikeText('Toronto', 'snow', 50), '5 cm');
  assert.equal(strikeText('New York', 'wind', 644), '40 mph');
  assert.equal(strikeText('New York', 'heat', 156), '60°F');
  assert.equal(strikeText('Montreal', 'cold', -50), '-5°C');
});

test('system prompt covers every peril, uses city units and builds the guardrail at runtime', () => {
  const prompt = systemPrompt(entries, '2026-12-13');
  for (const peril of ['rain', 'snow', 'wind', 'heat', 'cold']) assert.match(prompt, new RegExp(peril));
  assert.match(prompt, /new-york-snow-2-in-2026-12-28/);
  assert.match(prompt, /Devnet play money/);
  assert.match(prompt, /New York: snow total at least 2 in over 2026-12-28 to 2026-12-30/);
  assert.match(prompt, /Toronto: total precipitation \(rain plus melted snow\) at least 5 mm/);
  assert.match(prompt, /New York wind: 40 mph/);
  assert.match(prompt, /Toronto cold: 0°C, -5°C, -10°C/);
  assert.doesNotMatch(prompt, /New York snow: 2 in/, 'created NYC snow market is not repeated as soon');
  assert.ok(soonLines(entries).length > 0);
  assert.match(prompt, new RegExp(`Never use the word "${'insur' + 'ance'}"`));
  const later = catalogContext(catalog, Math.floor(Date.parse('2026-12-30T12:00:00Z') / 1000));
  assert.equal(later.find(e => e.id === 'new-york-snow-2-in-2026-12-28')?.status, 'trading ended');
});

test('unknown marketId is rejected and never becomes a trade', () => {
  const r = validateModelOutput({reply: 'Vancouver works', trade: {marketId: 'vancouver-rain-10-mm-2026-12-14', side: 'yes', budget: 20}}, entries, 'm');
  assert.equal(r.mode, 'gemini');
  assert.equal((r as {trade?: unknown}).trade, undefined);
  assert.match((r as {tradeRejected?: string}).tradeRejected ?? '', /not in the listed catalog/);
});

test('closed markets are rejected', () => {
  const later = catalogContext(catalog, Math.floor(Date.parse('2026-12-30T12:00:00Z') / 1000));
  const closed = later.find(e => e.id === 'new-york-snow-2-in-2026-12-28')!;
  const r = validateModelOutput({reply: 'x', trade: {marketId: closed.id, side: 'yes', budget: 5}}, later, 'm');
  assert.equal((r as {trade?: unknown}).trade, undefined);
  assert.match((r as {tradeRejected?: string}).tradeRejected ?? '', /ended/);
});

test('budget cap and positivity are enforced', () => {
  assert.equal(validateBudget(MAX_BUDGET_MUSDC + 1), null);
  assert.equal(validateBudget(0), null);
  assert.equal(validateBudget(-5), null);
  assert.equal(validateBudget('abc'), null);
  assert.equal(validateBudget(20), '20');
  assert.equal(validateBudget(10.1234567), '10.123457');
  const over = validateModelOutput({reply: 'x', trade: {marketId: toronto10.id, side: 'yes', budget: 5000}}, entries, 'm');
  assert.equal((over as {trade?: unknown}).trade, undefined);
  assert.match((over as {tradeRejected?: string}).tradeRejected ?? '', /at most 1000 mUSDC/);
});

test('valid proposal maps the catalog id to the market address', () => {
  const r = validateModelOutput({reply: 'New York snow fits.', trade: {marketId: nycSnowLate.id, side: 'yes', budget: 20}}, entries, 'm');
  assert.deepEqual((r as {trade?: unknown}).trade, {marketId: nycSnowLate.id, address: nycSnowLate.address, side: 'yes', budget: '20'});
});

test(`the word ${'insur' + 'ance'} is scrubbed from replies`, () => {
  const r = validateModelOutput({reply: `Think of it as ${'insur' + 'ance'}.`}, entries, 'm');
  assert.equal((r as {reply: string}).reply, 'Think of it as weather hedge.');
});

test('chat body: mobile contract limits of 20 messages and 600 characters', () => {
  assert.equal(MAX_MESSAGES, 20);
  assert.equal(parseChatBody({}).ok, false);
  assert.equal(parseChatBody({messages: [{role: 'system', text: 'hi'}]}).ok, false);
  assert.equal(parseChatBody({messages: [{role: 'user', text: 'x'.repeat(601)}]}).ok, false);
  assert.equal(parseChatBody({messages: [{role: 'user', text: 'a'}, {role: 'assistant', text: 'b'}]}).ok, false);
  const twenty = Array.from({length: 19}, (_, i) => ({role: i % 2 ? 'user' : 'assistant', text: `m${i}`})).concat([{role: 'user', text: 'last'}]);
  assert.equal(parseChatBody({messages: twenty}).ok, true);
  const over = [{role: 'user', text: 'first'}, ...twenty];
  const parsed = parseChatBody({messages: over});
  assert.equal(parsed.ok, false);
  if (!parsed.ok) assert.equal(parsed.status, 413);
});

test('mocked Gemini proposal round-trips; key goes only in the header', async () => {
  let seen: RequestInit | undefined, url = '';
  const f = (async (u: string, init: RequestInit) => {url = u; seen = init; return okFetch({reply: 'ok', trade: {marketId: nycSnowLate.id, side: 'yes', budget: 20}})();}) as unknown as typeof fetch;
  const r = await runHelperChat(user('Hedge snow in New York with 20 mUSDC'), catalog, {apiKey: 'test-key', fetch: f, now});
  assert.equal(r.mode, 'gemini');
  assert.equal((r as {trade?: {address: string}}).trade?.address, nycSnowLate.address);
  assert.ok(!url.includes('test-key'));
  assert.ok(!String(seen?.body).includes('test-key'));
  assert.equal((seen?.headers as Record<string, string>)['x-goog-api-key'], 'test-key');
  assert.match(url, /gemini-3\.5-flash-lite:generateContent$/);
});

test('fallback: 429 quota, server error, network error, bad JSON and missing key all return basic mode', async () => {
  const status = (s: number) => (async () => new Response('{}', {status: s})) as typeof fetch;
  assert.deepEqual(await runHelperChat(user('x'), catalog, {apiKey: 'k', fetch: status(429), now}), {mode: 'basic', reason: 'quota'});
  const exhausted = (async () => new Response(JSON.stringify({error: {status: 'RESOURCE_EXHAUSTED'}}), {status: 403})) as typeof fetch;
  assert.deepEqual(await runHelperChat(user('x'), catalog, {apiKey: 'k', fetch: exhausted, now}), {mode: 'basic', reason: 'quota'});
  assert.deepEqual(await runHelperChat(user('x'), catalog, {apiKey: 'k', fetch: status(500), now}), {mode: 'basic', reason: 'unavailable', upstream: '500'});
  assert.deepEqual(await runHelperChat(user('x'), catalog, {apiKey: 'k', fetch: (async () => {throw Error('down');}) as typeof fetch, now}), {mode: 'basic', reason: 'unavailable'});
  const bad = (async () => new Response(JSON.stringify({candidates: [{content: {parts: [{text: 'not json'}]}}]}))) as typeof fetch;
  assert.deepEqual(await runHelperChat(user('x'), catalog, {apiKey: 'k', fetch: bad, now}), {mode: 'basic', reason: 'invalid-output'});
  let called = false;
  assert.deepEqual(await runHelperChat(user('x'), catalog, {fetch: (async () => {called = true; return new Response();}) as typeof fetch, now}), {mode: 'basic', reason: 'not-configured'});
  assert.equal(called, false);
});

test('fallback makes exactly one Gemini call (no retry, no other model)', async () => {
  const urls: string[] = [];
  const f = (async (u: string) => {urls.push(u); return new Response('{}', {status: 429});}) as unknown as typeof fetch;
  await runHelperChat(user('x'), catalog, {apiKey: 'k', fetch: f, now});
  assert.equal(urls.length, 1);
});

test('rate limiter allows N per window per key', () => {
  const allow = createRateLimiter(2, 1000);
  assert.equal(allow('a', 0), true);
  assert.equal(allow('a', 1), true);
  assert.equal(allow('a', 2), false);
  assert.equal(allow('b', 2), true);
  assert.equal(allow('a', 1001), true);
});
