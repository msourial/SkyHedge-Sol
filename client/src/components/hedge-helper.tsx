import {useEffect, useMemo, useRef, useState, type FormEvent} from 'react';
import type {MarketAccount} from '@pm-amm/sdk';
import {marketRisk, riskLabel, sizeHedge, suggestHedge, type BuyDirection, type HedgeCatalog, type HedgeResult, type HedgeSuggestion} from '@shared/pm-amm/hedge-helper';
import {MAX_MESSAGES, MAX_MESSAGE_CHARS, type ChatMessage, type ChatResult, type ProposedTrade} from '@shared/pm-amm/helper-chat';
import {marketState} from '@shared/pm-amm/trading';
import {units} from '@/lib/pm-amm';
import {ShareHedge} from '@/components/share-hedge';
import {formatBudget} from '@shared/pm-amm/share-link';
import {rainFace, replyInCityUnits} from '@shared/pm-amm/display-units';
import {helperExamples} from '@shared/pm-amm/helper-examples';

type UiMessage =
  | {id: number; role: 'user'; text: string}
  | {id: number; role: 'assistant'; mode: 'gemini'; text: string; trade?: ProposedTrade; rejected?: string}
  | {id: number; role: 'assistant'; mode: 'basic'; query: string; note: string};

const BASIC_NOTE = 'Basic mode: the AI chat is unavailable right now, so this reply uses the built-in rule-based parser.';

/** Text sent back to the model so follow-ups keep context; quotes are never echoed. */
function historyText(m: UiMessage): string {
  if (m.role === 'user') return m.text;
  if (m.mode === 'gemini') return m.trade ? `${m.text}\n[Proposed trade: ${m.trade.marketId}, ${m.trade.side}, budget ${m.trade.budget} mUSDC]` : m.text;
  return 'Basic mode reply from the rule-based parser.';
}

export async function requestChat(messages: ChatMessage[], fetchImpl: typeof fetch = fetch): Promise<ChatResult> {
  try {
    const res = await fetchImpl('/api/helper/chat', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({messages})});
    if (!res.ok) return {mode: 'basic', reason: res.status === 429 ? 'quota' : 'unavailable'};
    const data = await res.json() as ChatResult;
    return data && (data.mode === 'gemini' || data.mode === 'basic') ? data : {mode: 'basic', reason: 'invalid-output'};
  } catch {
    return {mode: 'basic', reason: 'unavailable'};
  }
}

function tradeSuggestion(trade: ProposedTrade, reason: string, catalog: HedgeCatalog, markets: Record<string, MarketAccount>): HedgeSuggestion | string {
  const market = catalog[trade.address], state = markets[trade.address];
  if (!market) return 'That market is not listed here.';
  if (!state) return 'Live quote unavailable. Refresh markets and ask again.';
  const now = Math.floor(Date.now() / 1000);
  try {
    const s = marketState(state, now);
    if (s.resolved || s.expired) return 'Trading has ended for this market.';
  } catch {return 'Live quote unavailable. Refresh markets and ask again.';}
  const direction: BuyDirection = trade.side === 'yes' ? 'usdcToYes' : 'usdcToNo';
  let q: ReturnType<typeof sizeHedge> = null;
  try {q = sizeHedge(state, direction, trade.budget, now);} catch {q = null;}
  if (!q) return 'No positive trade can be quoted for this budget right now.';
  return {address: trade.address, market, direction, q, reason};
}

function strikeText(request: {strikeLabel?: string; thresholdTenths?: number; location?: string} | undefined): string {
  if (request?.strikeLabel) return request.strikeLabel;
  if (request?.thresholdTenths == null) return 'Any listed strike';
  const label = request.location ? rainFace({city: request.location, thresholdTenths: request.thresholdTenths}).label : `${request.thresholdTenths / 10} mm`;
  return `≥ ${label}`;
}

function SuggestionCard({suggestion, canReview, busy, onReview}: {suggestion: HedgeSuggestion; canReview: boolean; busy: boolean; onReview: (s: HedgeSuggestion) => void}) {
  const side = suggestion.direction === 'usdcToYes' ? 'Yes' : 'No';
  return <article aria-label="Suggested trade" className="pm-chat-trade">
    <h3>{suggestion.market.spec.city} · {side}</h3>
    <p>Rain · {suggestion.market.spec.start} – {suggestion.market.spec.end} · strike ≥ {rainFace(suggestion.market.spec).label}</p>
    <dl className="pm-helper-fields"><div><dt>You pay (estimate)</dt><dd>{units(suggestion.q.amount)} mUSDC</dd></div><div><dt>Shares (estimate)</dt><dd>{units(suggestion.q.out)} {side}</dd></div><div><dt>Fee included (estimate)</dt><dd>{units(suggestion.q.fee)} mUSDC</dd></div></dl>
    <p className="pm-small">Quote from the app’s Devnet pricing engine. This is a suggestion; nothing trades until you review and confirm.</p>
    <button type="button" className="pm-primary" disabled={busy || !canReview} onClick={() => onReview(suggestion)}>Review this trade</button>
    <ShareHedge market={suggestion.address} side={suggestion.direction === 'usdcToYes' ? 'yes' : 'no'} budget={formatBudget(suggestion.q.amount)}/>
    {!canReview && <p className="pm-small">Wait for the demo wallet or connect Phantom to review this trade.</p>}
  </article>;
}

/** Recomputed from live market state on every refresh, like the original helper. */
function BasicReply({query, catalog, markets, canReview, busy, onReview}: {query: string; catalog: HedgeCatalog; markets: Record<string, MarketAccount>; canReview: boolean; busy: boolean; onReview: (s: HedgeSuggestion) => void}) {
  const result = useMemo<HedgeResult | null>(() => {try {return suggestHedge(query, catalog, markets);} catch {return null;}}, [query, catalog, markets]);
  if (!result) return <p className="pm-error">The helper could not read the loaded markets. Refresh markets and try again.</p>;
  const request = result.request, suggestion = result.suggestion;
  return <div className="pm-helper-reply">
    <h3>Parsed request</h3>
    <dl className="pm-helper-fields"><div><dt>Location</dt><dd>{request?.location ?? 'Needed'}</dd></div><div><dt>Weather risk</dt><dd>{request?.riskType ? riskLabel(request.riskType) : 'Needed'}</dd></div><div><dt>Dates</dt><dd>{request?.startDate && request.endDate ? `${request.startDate} – ${request.endDate}` : 'Needed'}</dd></div><div><dt>Strike</dt><dd>{strikeText(request)}</dd></div><div><dt>Budget</dt><dd>{request?.maxPay ? `${request.maxPay} mUSDC` : 'Needed'}</dd></div></dl>
    <p>{result.message}</p>
    {!!result.issues.length && <ul>{result.issues.map(issue => <li key={issue}>{issue}</li>)}</ul>}
    {suggestion && <><SuggestionCard suggestion={suggestion} canReview={canReview} busy={busy} onReview={onReview}/><p>{replyInCityUnits(suggestion.reason)}</p></>}
    {!!result.closest.length && <div><h3>Closest markets</h3><ul className="pm-helper-closest">{result.closest.map(entry => <li key={entry.address}>
      <strong>{entry.market.spec.city}</strong> · {riskLabel(marketRisk(entry.market))}<br/>
      {entry.market.spec.start} – {entry.market.spec.end} · strike ≥ {rainFace(entry.market.spec).label}<br/>
      <span>{entry.status}</span>{entry.differences.map(difference => <p key={difference}>{difference}</p>)}
    </li>)}</ul></div>}
  </div>;
}

export function HedgeHelper({catalog, markets, canReview, busy, onReview}: {catalog: HedgeCatalog; markets: Record<string, MarketAccount>; canReview: boolean; busy: boolean; onReview: (suggestion: HedgeSuggestion) => void}) {
  const [input, setInput] = useState(''), [messages, setMessages] = useState<UiMessage[]>([]), [pending, setPending] = useState(false);
  const nextId = useRef(1), logRef = useRef<HTMLDivElement>(null);
  useEffect(() => {const el = logRef.current; if (el) el.scrollTop = el.scrollHeight;}, [messages, pending]);

  async function send(text: string) {
    const clean = text.trim().slice(0, MAX_MESSAGE_CHARS);
    if (!clean || pending) return;
    const user: UiMessage = {id: nextId.current++, role: 'user', text: clean};
    const thread = [...messages, user];
    setMessages(thread);
    setInput('');
    setPending(true);
    const history: ChatMessage[] = thread.map(m => ({role: m.role, text: historyText(m).slice(0, MAX_MESSAGE_CHARS)})).slice(-MAX_MESSAGES);
    const reply = await requestChat(history);
    const answer: UiMessage = reply.mode === 'gemini'
      ? {id: nextId.current++, role: 'assistant', mode: 'gemini', text: replyInCityUnits(reply.reply), trade: reply.trade, rejected: reply.tradeRejected ? replyInCityUnits(reply.tradeRejected) : reply.tradeRejected}
      : {id: nextId.current++, role: 'assistant', mode: 'basic', query: clean, note: BASIC_NOTE};
    setMessages(current => [...current, answer]);
    setPending(false);
  }
  function submit(event: FormEvent) {event.preventDefault(); void send(input);}

  const examples = helperExamples(catalog, 'New York');
  return <section className="pm-helper" aria-labelledby="hedge-helper-title">
    <div className="pm-chat-head"><h2 id="hedge-helper-title">Hedge helper</h2>{!!messages.length && <button type="button" className="pm-chat-clear" disabled={pending} onClick={() => setMessages([])}>New chat</button>}</div>
    <p>Chat about a weather risk: where, when, rain or snow, and the most you can spend. The helper only suggests markets listed below, and every price comes from the app’s live Devnet quote. You confirm every trade yourself.</p>
    <div className="pm-chat-log" ref={logRef} role="log" aria-live="polite" aria-label="Hedge helper conversation">
      {!messages.length && examples.length > 0 && <div className="pm-chat-starters"><p className="pm-small">Try asking:</p>{examples.map(prompt => <button type="button" key={prompt.text} disabled={pending} onClick={() => setInput(prompt.text)}>{prompt.text}</button>)}</div>}
      {messages.map(m => {
        if (m.role === 'user') return <div key={m.id} className="pm-chat-msg pm-chat-user"><p>{m.text}</p></div>;
        if (m.mode === 'gemini') {
          const suggestion = m.trade ? tradeSuggestion(m.trade, m.text, catalog, markets) : undefined;
          return <div key={m.id} className="pm-chat-msg pm-chat-bot"><p className="pm-chat-text">{m.text}</p>
            {m.rejected && <p className="pm-small">{m.rejected}</p>}
            {typeof suggestion === 'string' && <p className="pm-small">{suggestion}</p>}
            {suggestion && typeof suggestion !== 'string' && <SuggestionCard suggestion={suggestion} canReview={canReview} busy={busy} onReview={onReview}/>}
          </div>;
        }
        return <div key={m.id} className="pm-chat-msg pm-chat-bot pm-chat-basic"><p className="pm-chat-note">{m.note}</p>
          <BasicReply query={m.query} catalog={catalog} markets={markets} canReview={canReview} busy={busy} onReview={onReview}/>
        </div>;
      })}
      {pending && <div className="pm-chat-msg pm-chat-bot" role="status"><span className="pm-chat-typing" aria-label="Helper is thinking"><i/><i/><i/></span></div>}
    </div>
    <form onSubmit={submit}>
      <label htmlFor="hedge-request">Describe your weather hedge</label>
      <div className="pm-helper-compose"><input id="hedge-request" value={input} onChange={event => setInput(event.target.value)} maxLength={MAX_MESSAGE_CHARS} placeholder="Toronto, rain mid December, budget 20 mUSDC" aria-describedby="hedge-parser-note" autoComplete="off"/><button type="submit" disabled={busy || pending || !input.trim()}>Send</button></div>
    </form>
    <p id="hedge-parser-note" className="pm-small">Check the market before you confirm. Devnet play money only. If the assistant is unavailable, a built-in parser answers instead.</p>
  </section>;
}
