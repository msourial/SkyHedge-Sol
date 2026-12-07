import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import type { MarketAccount } from '@pm-amm/sdk';
import { marketState } from '../../../shared/pm-amm/trading.ts';
import { sizeHedge, type HedgeCatalog, type HedgeSuggestion } from '../../../shared/pm-amm/hedge-helper.ts';
import { lineTokens as C } from '../../../shared/ui-tokens.ts';
import { Group, ui } from '../line/primitives.tsx';
import { LinePressable } from '../line/pressable.tsx';
import { protectStyles as s, TicketRow } from '../line/ProtectLine.tsx';
import { helperView, HELPER_NOTE, HELPER_PLACEHOLDER, RULE_NOTE, suggestionCard, type HelperView } from './hedge-helper-view.ts';
import { usesImperial } from './display-units.ts';
import { helperExamples } from './helper-examples.ts';
import { FadeRise, TypingDots } from './premium-motion.tsx';
import { BASIC_NOTE, MAX_MESSAGE_CHARS, MAX_MESSAGES, requestHelperChat, type ChatMessage, type ChatTrade } from './helper-chat-client.ts';

type Turn =
  | { role: 'user'; text: string }
  | { role: 'assistant'; mode: 'gemini'; text: string; trade?: ChatTrade; rejected?: string }
  | { role: 'assistant'; mode: 'basic'; query: string };

function quoted(trade: ChatTrade, catalog: HedgeCatalog, markets: Record<string, MarketAccount>): HedgeSuggestion | string {
  const market = catalog[trade.address], state = markets[trade.address];
  if (!market || !state) return 'Refresh markets to quote this trade.';
  const now = Math.floor(Date.now() / 1000);
  try { const chain = marketState(state, now); if (chain.resolved || chain.expired) return 'Trading has ended for this market.'; }
  catch { return 'Refresh markets to quote this trade.'; }
  const direction = trade.side === 'yes' ? 'usdcToYes' as const : 'usdcToNo' as const;
  const q = sizeHedge(state, direction, trade.budget, now);
  if (!q) return 'No positive trade can be quoted for this budget right now.';
  return { address: trade.address, market, direction, q, reason: '' };
}

function Suggestion({ suggestion, busy, onReview }: { suggestion: NonNullable<HelperView['suggestion']>; busy: boolean; onReview: (s: NonNullable<HelperView['suggestion']>) => void }) {
  return <Group style={{ marginTop: 12, paddingTop: 14 }}>
    <View style={{ paddingHorizontal: 14 }}><Text style={ui.figure}>{suggestion.title}</Text><Text style={[ui.label, { marginTop: 4 }]}>{suggestion.subline}</Text></View>
    {suggestion.rows.map((row, i) => <TicketRow key={row.label} {...row} divider={i > 0}/>)}
    <View style={{ paddingHorizontal: 14, paddingBottom: 14 }}>
      {suggestion.reason ? <Text style={s.note}>{suggestion.reason}</Text> : null}
      <Text style={s.note}>This is a suggestion. The trade screen shows the latest quote, and nothing is sent until you approve in your wallet.</Text>
      <LinePressable accessibilityRole="button" disabled={busy} onPress={() => onReview(suggestion)} style={[ui.cta, { marginTop: 12 }, busy && { backgroundColor: C.surface2 }]}><Text style={ui.ctaText}>Review this trade</Text></LinePressable>
    </View>
  </Group>;
}

function RuleReply({ query, catalog, markets, busy, onReview }: { query: string; catalog: HedgeCatalog; markets: Record<string, MarketAccount>; busy: boolean; onReview: (s: NonNullable<HelperView['suggestion']>) => void }) {
  let view: HelperView | null = null;
  try { view = helperView(query, catalog, markets); } catch { view = null; }
  if (!view) return <Text accessibilityRole="alert" style={s.note}>The helper could not read the loaded markets. Pull to refresh and try again.</Text>;
  return <>
    <Text style={s.note}>{BASIC_NOTE}</Text>
    <Text style={s.note}>{RULE_NOTE}</Text>
    <Text style={[ui.label, { marginTop: 14, marginBottom: 6 }]}>Parsed request</Text>
    <Group>{view.parsed.map((row, i) => <TicketRow key={row.label} {...row} divider={i > 0}/>)}</Group>
    <Text style={[ui.body, { marginTop: 10 }]}>{view.message}</Text>
    {view.issues.map(issue => <Text key={issue} style={s.note}>• {issue}</Text>)}
    {view.suggestion ? <Suggestion suggestion={view.suggestion} busy={busy} onReview={onReview}/> : null}
    {view.closest.length ? <>
      <Text style={[ui.label, { marginTop: 14, marginBottom: 6 }]}>Closest markets</Text>
      <Group>{view.closest.map((c, i) => <View key={c.key} style={{ paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: C.divider }}>
        <Text style={ui.figure}>{c.title}</Text><Text style={[ui.label, { marginTop: 2 }]}>{c.subline}</Text><Text style={[ui.label, { marginTop: 2 }]}>{c.status}</Text>
        {c.differences.map(d => <Text key={d} style={[ui.label, { marginTop: 2 }]}>{d}</Text>)}
      </View>)}</Group>
    </> : null}
  </>;
}

/** Asks the server chat, then the on-phone rules. A suggestion only pre-fills the trade screen. */
export function HedgeHelper({ catalog, markets, busy, onReview, city = '' }: { catalog: HedgeCatalog; markets: Record<string, MarketAccount>; busy: boolean; onReview: (s: NonNullable<HelperView['suggestion']>) => void; city?: string }) {
  const [input, setInput] = useState(''), [turns, setTurns] = useState<Turn[]>([]), [pending, setPending] = useState(false);
  const examples = helperExamples(catalog, city.trim() || 'New York');
  const send = async () => {
    const text = input.trim().slice(0, MAX_MESSAGE_CHARS);
    if (!text || pending) return;
    const history: ChatMessage[] = [...turns.map(turn => ({ role: turn.role, text: turn.role === 'user' ? turn.text : turn.mode === 'gemini' ? turn.text : 'Basic mode reply from the on-phone rules.' })), { role: 'user' as const, text }].slice(-MAX_MESSAGES);
    setTurns(current => [...current, { role: 'user', text }]);
    setInput('');
    setPending(true);
    const reply = await requestHelperChat(history);
    setTurns(current => [...current, reply.mode === 'gemini'
      ? { role: 'assistant', mode: 'gemini', text: reply.reply, trade: reply.trade, rejected: reply.tradeRejected }
      : { role: 'assistant', mode: 'basic', query: text }]);
    setPending(false);
  };
  return <View style={{ marginTop: 16 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text accessibilityRole="header" style={ui.section}>Hedge helper</Text>
      {turns.length ? <LinePressable accessibilityRole="button" accessibilityLabel="New chat" disabled={pending} onPress={() => setTurns([])}><Text style={s.link}>New chat</Text></LinePressable> : null}
    </View>
    <Text style={[ui.body, { marginTop: 6 }]}>{`Describe your city, weather risk, dates and the most you can pay. You can also name a strike, ${usesImperial(city) ? 'like over 1 inch' : 'like over 10 mm'}. We look for one trade in the markets below.`}</Text>
    {examples.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>{examples.map((example, index) => <FadeRise key={example.text} index={index}><LinePressable accessibilityRole="button" accessibilityLabel={example.text} onPress={() => { if (!pending) setInput(example.text); }} style={{ minHeight: 48, borderRadius: 999, backgroundColor: C.surface1, paddingHorizontal: 14, paddingVertical: 8, justifyContent: 'center' }}><Text style={[ui.body, { color: C.fg }]}>{example.text}</Text></LinePressable></FadeRise>)}</View> : null}
    {turns.map((turn, index) => {
      if (turn.role === 'user') return <FadeRise key={index}><Text style={[ui.figure, { marginTop: 12 }]}>{turn.text}</Text></FadeRise>;
      if (turn.mode === 'basic') return <FadeRise key={index}><RuleReply query={turn.query} catalog={catalog} markets={markets} busy={busy} onReview={onReview}/></FadeRise>;
      const trade = turn.trade ? quoted(turn.trade, catalog, markets) : null;
      return <FadeRise key={index}>
        <Text style={[ui.body, { marginTop: 8 }]}>{turn.text}</Text>
        {turn.rejected ? <Text style={s.note}>{turn.rejected}</Text> : null}
        {typeof trade === 'string' ? <Text style={s.note}>{trade}</Text> : null}
        {trade && typeof trade !== 'string' ? <Suggestion suggestion={suggestionCard(trade)} busy={busy} onReview={onReview}/> : null}
      </FadeRise>;
    })}
    {pending ? <TypingDots/> : null}
    <TextInput accessibilityLabel="Describe your weather hedge" value={input} onChangeText={setInput} onSubmitEditing={() => { void send(); }} returnKeyType="search" maxLength={MAX_MESSAGE_CHARS} multiline blurOnSubmit placeholder={HELPER_PLACEHOLDER} placeholderTextColor={C.dryText} style={[ui.body, { color: C.fg, marginTop: 12, minHeight: 72, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, backgroundColor: C.surface1, textAlignVertical: 'top' }]}/>
    <LinePressable accessibilityRole="button" disabled={busy || pending || !input.trim()} onPress={() => { void send(); }} style={[ui.cta, { marginTop: 10 }, (busy || pending || !input.trim()) && { backgroundColor: C.surface2 }]}><Text style={ui.ctaText}>Find a trade</Text></LinePressable>
    <Text style={s.note}>{HELPER_NOTE}</Text>
  </View>;
}
