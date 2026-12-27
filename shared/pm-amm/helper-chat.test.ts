import {test} from 'node:test';
import assert from 'node:assert/strict';
import catalogJson from './markets.devnet.json';
import type {HedgeCatalog} from './hedge-helper';
import {catalogContext, createRateLimiter, MAX_BUDGET_MUSDC, MAX_MESSAGES, parseChatBody, runHelperChat, systemPrompt, validateBudget, validateModelOutput} from './helper-chat';

const catalog = catalogJson as HedgeCatalog;
const now = new Date('2026-11-29T12:00:00Z');
const entries = catalogContext(catalog, Math.floor(now.getTime() / 1000));
const montreal10 = entries.find(e => e.id === 'montreal-10mm-2026-12-14')!;
const okFetch = (payload: unknown, status = 200): typeof fetch => (async () => new Response(JSON.stringify({candidates: [{content: {parts: [{text: JSON.stringify(payload)}]}}]}), {status})) as typeof fetch;
const user = (text: string) => [{role: 'user' as const, text}];

test('catalog context lists visible markets only, with stable ids and status', () => {
  assert.ok(montreal10, 'Montreal 10 mm id present');
  assert.equal(montreal10.status, 'open');
  assert.equal(entries.some(e => e.city === 'Seattle' || e.city === 'Miami'), false);
  assert.equal(entries.find(e => e.id.endsWith('-demo'))?.status, 'trading ended');
  const prompt = systemPrompt(entries, '2026-11-29');
  assert.match(prompt, /montreal-10mm-2026-12-14/);
  assert.match(prompt, /Devnet play money/);
  assert.match(prompt, /- Toronto: 5 mm \(2026-12-14 to 2026-12-16\), 10 mm \(2026-12-14 to 2026-12-16\), 25 mm/);
  assert.match(prompt, /- Montreal: 5 mm \(2026-12-14 to 2026-12-16\), 10 mm \(2026-12-14 to 2026-12-16\)\n/);
  assert.match(prompt, new RegExp(`Never use the word "${'insur' + 'ance'}"`));
});

test('unknown marketId is rejected and never becomes a trade', () => {
  const r = validateModelOutput({reply: 'Vancouver works', trade: {marketId: 'vancouver-10mm-2026-12-14', side: 'yes', budget: 20}}, entries, 'm');
  assert.equal(r.mode, 'gemini');
  assert.equal((r as {trade?: unknown}).trade, undefined);
  assert.match((r as {tradeRejected?: string}).tradeRejected ?? '', /not in the listed catalog/);
});

test('closed (historical demo) markets are rejected', () => {
  const demo = entries.find(e => e.status !== 'open')!;
  const r = validateModelOutput({reply: 'x', trade: {marketId: demo.id, side: 'yes', budget: 5}}, entries, 'm');
  assert.equal((r as {trade?: unknown}).trade, undefined);
});

test('budget cap and positivity are enforced', () => {
  assert.equal(validateBudget(MAX_BUDGET_MUSDC + 1), null);
  assert.equal(validateBudget(0), null);
  assert.equal(validateBudget(-5), null);
  assert.equal(validateBudget('abc'), null);
  assert.equal(validateBudget(20), '20');
  assert.equal(validateBudget(10.1234567), '10.123457');
  const over = validateModelOutput({reply: 'x', trade: {marketId: montreal10.id, side: 'yes', budget: 5000}}, entries, 'm');
  assert.equal((over as {trade?: unknown}).trade, undefined);
  assert.match((over as {tradeRejected?: string}).tradeRejected ?? '', /at most 1000 mUSDC/);
});

test('valid proposal maps the catalog id to the market address', () => {
  const r = validateModelOutput({reply: 'Montreal 10 mm fits.', trade: {marketId: montreal10.id, side: 'yes', budget: 20}}, entries, 'm');
  assert.deepEqual((r as {trade?: unknown}).trade, {marketId: montreal10.id, address: montreal10.address, side: 'yes', budget: '20'});
});

test(`the word ${'insur' + 'ance'} is scrubbed from replies`, () => {
  const r = validateModelOutput({reply: `Think of it as ${'insur' + 'ance'}.`}, entries, 'm');
  assert.equal((r as {reply: string}).reply, 'Think of it as weather hedge.');
});

test('chat body: limits, roles and ~10 turn cap', () => {
  assert.equal(parseChatBody({}).ok, false);
  assert.equal(parseChatBody({messages: [{role: 'system', text: 'hi'}]}).ok, false);
  assert.equal(parseChatBody({messages: [{role: 'user', text: 'x'.repeat(601)}]}).ok, false);
  assert.equal(parseChatBody({messages: [{role: 'user', text: 'a'}, {role: 'assistant', text: 'b'}]}).ok, false);
  const long = Array.from({length: 30}, (_, i) => ({role: i % 2 ? 'assistant' : 'user', text: `m${i}`})).concat([{role: 'user', text: 'last'}]);
  const parsed = parseChatBody({messages: long});
  assert.ok(parsed.ok);
  if (parsed.ok) {assert.ok(parsed.messages.length <= MAX_MESSAGES); assert.equal(parsed.messages[0].role, 'user'); assert.equal(parsed.messages.at(-1)!.text, 'last');}
});

test('mocked Gemini proposal round-trips; key goes only in the header', async () => {
  let seen: RequestInit | undefined, url = '';
  const f = (async (u: string, init: RequestInit) => {url = u; seen = init; return okFetch({reply: 'ok', trade: {marketId: montreal10.id, side: 'yes', budget: 20}})();}) as unknown as typeof fetch;
  const r = await runHelperChat(user('snow in Montreal'), catalog, {apiKey: 'test-key', fetch: f, now});
  assert.equal(r.mode, 'gemini');
  assert.equal((r as {trade?: {address: string}}).trade?.address, montreal10.address);
  assert.ok(!url.includes('test-key'));
  assert.ok(!String(seen?.body).includes('test-key'));
  assert.equal((seen?.headers as Record<string, string>)['x-goog-api-key'], 'test-key');
  assert.match(url, /gemini-3\.5-flash-lite:generateContent$/);
});

test('fallback: 429 quota, server error, network error, bad JSON and missing key all return basic mode', async () => {
  const status = (s: number) => (async () => new Response('{}', {status: s})) as typeof fetch;
  assert.deepEqual(await runHelperChat(user('x'), catalog, {apiKey: 'k', fetch: status(429), now}), {mode: 'basic', reason: 'quota'});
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
