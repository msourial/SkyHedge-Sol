/**
 * Server-side grounding and validation for the Gemini-backed hedge chat.
 * Pure functions only: the Pages Function supplies fetch, the API key and the
 * clock, so tests can mock Gemini. The model never prices a trade; the client
 * quotes any proposal with the shared trade engine before review.
 */
import {marketRisk, riskLabel, type HedgeCatalog, type HedgeMarket} from './hedge-helper';
import {formatStoredTrigger, IMPERIAL_CITIES, specPeril, type PmPeril} from './peril';
import {exactInchAmount, isUsNonRoundInchRain} from './round-inch';
import {proposedMarkets} from './proposed-perils';

export const HELPER_MODEL_DEFAULT = 'gemini-3.5-flash-lite';
export const MAX_TURNS = 10;
export const MAX_MESSAGES = MAX_TURNS * 2;
export const MAX_MESSAGE_CHARS = 600;
export const MAX_TOTAL_CHARS = 8000;
export const MAX_BUDGET_MUSDC = 1000;

export type ChatRole = 'user' | 'assistant';
export interface ChatMessage {role: ChatRole; text: string}
export type TradeSide = 'yes' | 'no';
export interface CatalogContextEntry {
  id: string; address: string; city: string; peril: PmPeril; measures: string;
  /** Strike in the city's display units: inches, mph and °F for US cities; mm, cm, km/h and °C for Canadian cities. */
  strike: string; thresholdTenths: number; start: string; end: string;
  source: string; status: 'open' | 'trading ended';
}
export interface ProposedTrade {marketId: string; address: string; side: TradeSide; budget: string}
export type ChatResult =
  | {mode: 'gemini'; model: string; reply: string; trade?: ProposedTrade; tradeRejected?: string}
  | {mode: 'basic'; reason: 'quota' | 'unavailable' | 'not-configured' | 'invalid-output'; upstream?: string};

const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const plain = (n: number) => Number.isInteger(n) ? String(n) : n.toFixed(1);

/** Strike text in the units the app shows for that city. */
export function strikeText(city: string, peril: PmPeril, thresholdTenths: number): string {
  if (peril !== 'rain') return formatStoredTrigger(IMPERIAL_CITIES.has(city), peril, thresholdTenths).label;
  if (!IMPERIAL_CITIES.has(city)) return `${plain(thresholdTenths / 10)} mm`;
  const exact = exactInchAmount(thresholdTenths / 10);
  return `${exact ?? (thresholdTenths / 100 / 2.54).toFixed(2)} in`;
}

/** Same visibility as the Markets list: hidden rows and US rain strikes that are not a half-inch step are left out. */
export function helperVisible(market: HedgeMarket): boolean {
  return !market.hidden && !isUsNonRoundInchRain({city: market.spec.city, thresholdTenths: market.spec.thresholdTenths, peril: market.spec.peril});
}

function perilOf(market: HedgeMarket): PmPeril {
  const risk = marketRisk(market);
  return risk === 'snow' || risk === 'wind' || risk === 'heat' || risk === 'cold' ? risk : specPeril(market.spec);
}

/** Visible markets only, with short stable ids the model can copy. */
export function catalogContext(catalog: HedgeCatalog, nowSec: number): CatalogContextEntry[] {
  return Object.entries(catalog).filter(([, m]) => helperVisible(m)).map(([address, m]) => {
    const s = m.spec;
    const peril = perilOf(m);
    const ended = !!s.historicalDemo || s.endTs <= nowSec;
    const strike = strikeText(s.city, peril, s.thresholdTenths);
    return {
      id: `${slug(s.city)}-${peril}-${slug(strike)}-${s.start}${s.historicalDemo ? '-demo' : ''}`,
      address, city: s.city, peril, measures: riskLabel(marketRisk(m)), strike, thresholdTenths: s.thresholdTenths,
      start: s.start, end: s.end,
      source: s.source === 'eccc' ? 'Environment and Climate Change Canada daily station data' : 'NOAA daily station data (GHCND)',
      status: ended ? 'trading ended' : 'open',
    };
  });
}

/** Wind, heat, cold and snow ladders shown as "Opens soon" in the app. Not Devnet markets, so never tradable. */
export function soonLines(entries: CatalogContextEntry[] = []): string[] {
  const groups = new Map<string, string[]>();
  for (const {spec} of proposedMarkets()) {
    const peril = specPeril(spec);
    // A proposed row that has since been created on Devnet is a real catalog market, not "soon".
    if (entries.some(e => e.city === spec.city && e.peril === peril && e.thresholdTenths === spec.thresholdTenths && e.start === spec.start && e.end === spec.end)) continue;
    const key = `${spec.city} ${peril}`;
    groups.set(key, [...(groups.get(key) ?? []), strikeText(spec.city, peril, spec.thresholdTenths)]);
  }
  return [...groups].map(([key, strikes]) => `- ${key}: ${strikes.join(', ')} (${proposedMarkets()[0]?.spec.start} to ${proposedMarkets()[0]?.spec.end})`);
}

const strikeRule = (e: CatalogContextEntry) => {
  if (e.measures.startsWith('total precipitation')) return `total precipitation (rain plus melted snow) at least ${e.strike}`;
  const cmp = e.peril === 'cold' ? 'daily minimum at or below' : e.peril === 'heat' ? 'daily maximum at or above' : e.peril === 'wind' ? 'gust at least' : 'total at least';
  return `${e.peril} ${cmp} ${e.strike}`;
};

export function systemPrompt(entries: CatalogContextEntry[], today: string): string {
  const line = (e: CatalogContextEntry) => `- ${e.city}: ${strikeRule(e)} over ${e.start} to ${e.end}`;
  const open = entries.filter(e => e.status === 'open').sort((a, b) => a.city.localeCompare(b.city) || a.peril.localeCompare(b.peril) || a.thresholdTenths - b.thresholdTenths);
  const ended = entries.filter(e => e.status !== 'open').sort((a, b) => a.city.localeCompare(b.city) || a.start.localeCompare(b.start));
  const lines = entries.map(e => `- id=${e.id} | city=${e.city} | peril=${e.peril} | measures=${e.measures} | strike: ${strikeRule(e)} over ${e.start} to ${e.end} | source=${e.source} | status=${e.status}`);
  const banned = 'insur' + 'ance', bannedVerb = 'insur' + 'e';
  return [
    'You are the SkyHedge hedge helper, a concise assistant inside a Solana Devnet weather-hedging demo.',
    `Today is ${today}. Yearless dates mean 2026.`,
    'Rules:',
    '- This is Devnet play money (mUSDC) only. Nothing has real value.',
    `- Never use the word "${banned}" or "${bannedVerb}". Say "weather hedge" or "hedge".`,
    '- SkyHedge covers five weather perils: rain, snow, wind, heat and cold. Treat them as equals.',
    '- Only discuss markets in the catalog below. Never invent markets, cities, strikes, dates, prices, odds, payouts, share counts or forecasts.',
    '- Do not state any price, probability, share count or fee. The app computes the live quote; say the app will show it.',
    '- Units: US cities (for example New York, Chicago, Dallas) use inches, mph and °F. Canadian cities (Toronto, Montreal) use mm, cm, km/h and °C. Always use the units shown in the catalog.',
    '- A "Yes" position pays if the measured value reaches the strike in the window (for cold: falls to or below it); "No" pays otherwise. Worried about bad weather ruining plans means Yes.',
    '- Canadian markets from Environment and Climate Change Canada measure total precipitation (rain plus melted snow), so they fit both rain and snow worries.',
    '- If the user asks for a city, peril or date that is not an open market, say it is not available and name the closest real markets by city, peril, strike and dates.',
    '- Wind, heat and cold ladders, and some snow ladders, are listed as "Opens soon" below. They are not Devnet markets yet, so never propose a trade on them; say they open soon.',
    '- Propose a trade only when you know the market, side and budget (in mUSDC). If the budget is missing, ask for it. If several strikes fit, briefly explain the choice (a lower rain or snow strike = more likely to pay, a higher strike = only heavier weather).',
    `- Budget must be a positive number up to ${MAX_BUDGET_MUSDC} mUSDC.`,
    '- Never propose a market whose status is "trading ended".',
    '- The user always reviews and confirms in the app. Never say a trade was placed, set up or booked; say "here is a trade to review".',
    '- Keep replies under 90 words, plain text, no markdown tables.',
    'Respond as JSON: {"reply": string, "trade": null or {"marketId": catalog id, "side": "yes"|"no", "budget": number}}.',
    'Open markets (complete list):',
    ...(open.length ? open.map(line) : ['- none right now']),
    'Markets whose trading has ended (listed for reference, never propose them):',
    ...(ended.length ? ended.map(line) : ['- none']),
    'Opens soon (not Devnet markets, never propose them):',
    ...soonLines(entries),
    'Market catalog:',
    ...lines,
  ].join('\n');
}

export function responseSchema() {
  return {
    type: 'OBJECT',
    properties: {
      reply: {type: 'STRING'},
      trade: {
        type: 'OBJECT', nullable: true,
        properties: {marketId: {type: 'STRING'}, side: {type: 'STRING', enum: ['yes', 'no']}, budget: {type: 'NUMBER'}},
        required: ['marketId', 'side', 'budget'],
      },
    },
    required: ['reply'],
  };
}

export type ParsedChatBody = {ok: true; messages: ChatMessage[]} | {ok: false; status: number; error: string};

/** At most MAX_MESSAGES messages of up to MAX_MESSAGE_CHARS characters; must end with a user message. */
export function parseChatBody(body: unknown): ParsedChatBody {
  const list = (body as {messages?: unknown})?.messages;
  if (!Array.isArray(list) || list.length === 0) return {ok: false, status: 400, error: 'messages required'};
  if (list.length > MAX_MESSAGES) return {ok: false, status: 413, error: `conversations are limited to ${MAX_MESSAGES} messages`};
  const messages: ChatMessage[] = [];
  for (const m of list) {
    const role = (m as ChatMessage)?.role, text = (m as ChatMessage)?.text;
    if ((role !== 'user' && role !== 'assistant') || typeof text !== 'string') return {ok: false, status: 400, error: 'invalid message'};
    const trimmed = text.trim();
    if (!trimmed) return {ok: false, status: 400, error: 'empty message'};
    if (trimmed.length > MAX_MESSAGE_CHARS) return {ok: false, status: 413, error: `messages are limited to ${MAX_MESSAGE_CHARS} characters`};
    messages.push({role, text: trimmed});
  }
  let recent = messages;
  while (recent.length && recent[0].role !== 'user') recent = recent.slice(1);
  if (!recent.length || recent[recent.length - 1].role !== 'user') return {ok: false, status: 400, error: 'last message must be from the user'};
  if (recent.reduce((n, m) => n + m.text.length, 0) > MAX_TOTAL_CHARS) return {ok: false, status: 413, error: 'conversation too long'};
  return {ok: true, messages: recent};
}

export function validateBudget(value: unknown): string | null {
  const n = typeof value === 'string' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0 || n > MAX_BUDGET_MUSDC) return null;
  const fixed = (Math.round(n * 1e6) / 1e6).toFixed(6).replace(/\.?0+$/, '');
  return Number(fixed) > 0 ? fixed : null;
}

const scrub = (text: string) => text.replace(/\binsur(?:ance|ed|e|ing)\b/gi, 'weather hedge');

/** Validates model JSON against the catalog. Unknown or closed markets and
 * out-of-range budgets never reach the client as trades. */
export function validateModelOutput(raw: unknown, entries: CatalogContextEntry[], model: string): ChatResult {
  const out = raw as {reply?: unknown; trade?: unknown};
  if (!out || typeof out.reply !== 'string' || !out.reply.trim()) return {mode: 'basic', reason: 'invalid-output'};
  const reply = scrub(out.reply.trim()).slice(0, 1200);
  const t = out.trade as {marketId?: unknown; side?: unknown; budget?: unknown} | null | undefined;
  if (!t) return {mode: 'gemini', model, reply};
  const entry = entries.find(e => e.id === t.marketId);
  if (!entry) return {mode: 'gemini', model, reply, tradeRejected: 'That market is not in the listed catalog, so no trade is suggested.'};
  if (entry.status !== 'open') return {mode: 'gemini', model, reply, tradeRejected: 'Trading has ended for that market, so no trade is suggested.'};
  if (t.side !== 'yes' && t.side !== 'no') return {mode: 'gemini', model, reply, tradeRejected: 'The suggested side was not Yes or No, so no trade is suggested.'};
  const budget = validateBudget(t.budget);
  if (!budget) return {mode: 'gemini', model, reply, tradeRejected: `Budgets must be more than 0 and at most ${MAX_BUDGET_MUSDC} mUSDC, so no trade is suggested.`};
  return {mode: 'gemini', model, reply, trade: {marketId: entry.id, address: entry.address, side: t.side, budget}};
}

export interface GeminiDeps {apiKey?: string; model?: string; fetch: typeof fetch; now: Date; timeoutMs?: number}

/** One Gemini call, no retries and no alternate model: any quota or service
 * error drops to the deterministic parser on the client (basic mode). */
export async function runHelperChat(messages: ChatMessage[], catalog: HedgeCatalog, deps: GeminiDeps): Promise<ChatResult> {
  if (!deps.apiKey) return {mode: 'basic', reason: 'not-configured'};
  const model = deps.model || HELPER_MODEL_DEFAULT;
  const entries = catalogContext(catalog, Math.floor(deps.now.getTime() / 1000));
  const body = {
    systemInstruction: {parts: [{text: systemPrompt(entries, deps.now.toISOString().slice(0, 10))}]},
    contents: messages.map(m => ({role: m.role === 'assistant' ? 'model' : 'user', parts: [{text: m.text}]})),
    generationConfig: {temperature: 0.2, maxOutputTokens: 600, responseMimeType: 'application/json', responseSchema: responseSchema()},
  };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? 15000);
  try {
    const res = await deps.fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: {'content-type': 'application/json', 'x-goog-api-key': deps.apiKey},
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (res.status === 429) return {mode: 'basic', reason: 'quota'};
    if (!res.ok) {
      // Status code and Google's error enum only (for example FAILED_PRECONDITION); never the request.
      let code = '';
      try {code = String(((await res.json()) as {error?: {status?: unknown}}).error?.status ?? '').replace(/[^A-Z_]/g, '').slice(0, 40);} catch {/* ignore */}
      // Google reports an exhausted free-tier quota as 429, and sometimes as RESOURCE_EXHAUSTED.
      if (code === 'RESOURCE_EXHAUSTED') return {mode: 'basic', reason: 'quota'};
      return {mode: 'basic', reason: 'unavailable', upstream: `${res.status}${code ? ' ' + code : ''}`};
    }
    const data = await res.json() as {candidates?: {content?: {parts?: {text?: string}[]}}[]};
    const text = data.candidates?.[0]?.content?.parts?.map(p => p.text ?? '').join('') ?? '';
    let parsed: unknown;
    try {parsed = JSON.parse(text);} catch {return {mode: 'basic', reason: 'invalid-output'};}
    return validateModelOutput(parsed, entries, model);
  } catch {
    return {mode: 'basic', reason: 'unavailable'};
  } finally {
    clearTimeout(timer);
  }
}

/** Best-effort per-isolate sliding window; not a security boundary. */
export function createRateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (key: string, now: number): boolean => {
    const recent = (hits.get(key) ?? []).filter(t => now - t < windowMs);
    if (recent.length >= limit) {hits.set(key, recent); return false;}
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 5000) hits.delete(hits.keys().next().value as string);
    return true;
  };
}
