import catalogJson from '../../../shared/pm-amm/markets.devnet.json';
import type {HedgeCatalog} from '../../../shared/pm-amm/hedge-helper';
import {createRateLimiter, parseChatBody, runHelperChat} from '../../../shared/pm-amm/helper-chat';

type Env = {GEMINI_API_KEY?: string; GEMINI_MODEL?: string};

const catalog = catalogJson as HedgeCatalog;
const allow = createRateLimiter(12, 10 * 60 * 1000);
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), {
  status,
  headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'},
});

export const onRequest: PagesFunction<Env> = async (context) => {
  const {request, env} = context;
  if (request.method !== 'POST') return json(405, {error: 'method not allowed'});
  const length = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(length) && length > 32 * 1024) return json(413, {error: 'payload too large'});
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  if (!allow(ip, Date.now())) return json(429, {mode: 'basic', reason: 'quota', error: 'Too many helper messages. Wait a few minutes and try again.'});
  let body: unknown;
  try {body = JSON.parse(await request.text());} catch {return json(400, {error: 'invalid JSON'});}
  const parsed = parseChatBody(body);
  if (!parsed.ok) return json(parsed.status, {error: parsed.error});
  // Workers' fetch must not be called as a method of another object (Illegal invocation), so wrap it.
  // The key is read from the Pages secret and only sent to Google in a header.
  const result = await runHelperChat(parsed.messages, catalog, {apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL, fetch: (input, init) => fetch(input, init), now: new Date()});
  // Free-tier quota exhausted: 429 so clients fall back to basic mode. No retry and no paid fallback.
  if (result.mode === 'basic' && result.reason === 'quota') return json(429, {mode: 'basic', reason: 'quota'});
  return json(200, result);
};
