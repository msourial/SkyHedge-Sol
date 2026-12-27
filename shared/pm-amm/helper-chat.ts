/**
 * Server-side grounding and validation for the Gemini-backed hedge chat.
 * Pure functions only: the Pages Function supplies fetch, the API key and the
 * clock, so tests can mock Gemini. The model never prices a trade; the client
 * quotes any proposal with the shared trade engine before review.
 */
import {marketRisk, riskLabel} from './hedge-risk';
import type {HedgeCatalog} from './hedge-helper';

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
  id: string; address: string; city: string; thresholdMm: number; start: string; end: string;
  measures: string; source: string; status: 'open' | 'trading ended';
}
export interface ProposedTrade {marketId: string; address: string; side: TradeSide; budget: string}
export type ChatResult =
  | {mode: 'gemini'; model: string; reply: string; trade?: ProposedTrade; tradeRejected?: string}
  | {mode: 'basic'; reason: 'quota' | 'unavailable' | 'not-configured' | 'invalid-output'; upstream?: string};

const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Visible (non-hidden) markets only, with short stable ids the model can copy. */
export function catalogContext(catalog: HedgeCatalog, nowSec: number): CatalogContextEntry[] {
  return Object.entries(catalog).filter(([, m]) => !m.hidden).map(([address, m]) => {
    const s = m.spec;
    const ended = !!s.historicalDemo || s.endTs <= nowSec;
    return {
      id: `${slug(s.city)}-${s.thresholdTenths / 10}mm-${s.start}${s.historicalDemo ? '-demo' : ''}`,
      address, city: s.city, thresholdMm: s.thresholdTenths / 10, start: s.start, end: s.end,
      measures: riskLabel(marketRisk(m)),
      source: s.source === 'eccc' ? 'Environment and Climate Change Canada daily station data' : 'NOAA daily station data (GHCND)',
      status: ended ? 'trading ended' : 'open',
    };
  });
}

export function systemPrompt(entries: CatalogContextEntry[], today: string): string {
  const byCity = new Map<string, string[]>();
  for (const e of entries.filter(e => e.status === 'open').sort((a, b) => a.thresholdMm - b.thresholdMm)) byCity.set(e.city, [...(byCity.get(e.city) ?? []), `${e.thresholdMm} mm (${e.start} to ${e.end})`]);
  const summary = [...byCity].map(([city, strikes]) => `- ${city}: ${strikes.join(', ')}`);
  const lines = entries.map(e => `- id=${e.id} | city=${e.city} | measures=${e.measures} | strike: total >= ${e.thresholdMm} mm over ${e.start} to ${e.end} | source=${e.source} | status=${e.status}`);
  return [
    'You are the SkyHedge hedge helper, a concise assistant inside a Solana Devnet weather-hedging demo.',
    `Today is ${today}. Yearless dates mean 2026.`,
    'Rules:',
    '- This is Devnet play money (mUSDC) only. Nothing has real value.',
    `- Never use the word "${'insur' + 'ance'}" or "${'insur' + 'e'}". Say "weather hedge" or "hedge".`,
    '- Only discuss markets in the catalog below. Never invent markets, cities, strikes, dates, prices, odds, payouts, share counts or forecasts.',
    '- Do not state any price, probability, share count or fee. The app computes the live quote; say the app will show it.',
    '- A "Yes" position pays if the measured total reaches the strike in the window; "No" pays if it stays below. Worried about rain/snow ruining plans means Yes.',
    '- Canadian rain markets from Environment and Climate Change Canada count rain plus melted snow, so they fit both rain and snow worries.',
    '- If the user asks for a city or date not in the catalog, say it is not available and name the closest real markets by city, strike and dates.',
    '- Propose a trade only when you know the market, side and budget (in mUSDC). If the budget is missing, ask for it. If several strikes fit, briefly explain the choice (lower strike = more likely to pay, higher strike = only heavier rain).',
    `- Budget must be a positive number up to ${MAX_BUDGET_MUSDC} mUSDC.`,
    '- Never propose a market whose status is "trading ended".',
    '- The user always reviews and confirms in the app. Never say a trade was placed, set up or booked; say "here is a trade to review".',
    '- When naming alternatives, use the summary below; it lists every open strike per city.',
    '- Keep replies under 90 words, plain text, no markdown tables.',
    'Respond as JSON: {"reply": string, "trade": null or {"marketId": catalog id, "side": "yes"|"no", "budget": number}}.',
    'Open markets by city (complete list):',
    ...summary,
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

/** Keeps the latest MAX_MESSAGES messages; must end with a user message. */
export function parseChatBody(body: unknown): ParsedChatBody {
  const list = (body as {messages?: unknown})?.messages;
  if (!Array.isArray(list) || list.length === 0) return {ok: false, status: 400, error: 'messages required'};
  if (list.length > 60) return {ok: false, status: 413, error: 'conversation too long'};
  const messages: ChatMessage[] = [];
  for (const m of list) {
    const role = (m as ChatMessage)?.role, text = (m as ChatMessage)?.text;
    if ((role !== 'user' && role !== 'assistant') || typeof text !== 'string') return {ok: false, status: 400, error: 'invalid message'};
    const trimmed = text.trim();
    if (!trimmed) return {ok: false, status: 400, error: 'empty message'};
    if (trimmed.length > MAX_MESSAGE_CHARS) return {ok: false, status: 413, error: `messages are limited to ${MAX_MESSAGE_CHARS} characters`};
    messages.push({role, text: trimmed});
  }
  let recent = messages.slice(-MAX_MESSAGES);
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
