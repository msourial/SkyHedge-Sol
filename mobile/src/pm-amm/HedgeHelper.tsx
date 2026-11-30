import { useMemo, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import type { MarketAccount } from '@pm-amm/sdk';
import type { HedgeCatalog } from '../../../shared/pm-amm/hedge-helper.ts';
import { lineTokens as C } from '../../../shared/ui-tokens.ts';
import { Group, ui } from '../line/primitives.tsx';
import { LinePressable } from '../line/pressable.tsx';
import { protectStyles as s, TicketRow } from '../line/ProtectLine.tsx';
import { helperView, HELPER_NOTE, HELPER_PLACEHOLDER, type HelperView } from './hedge-helper-view.ts';

/** Rule-based hedge helper. A suggestion only pre-fills the existing trade screen; approval stays in SignSheet. */
export function HedgeHelper({ catalog, markets, busy, onReview }: { catalog: HedgeCatalog; markets: Record<string, MarketAccount>; busy: boolean; onReview: (s: NonNullable<HelperView['suggestion']>) => void }) {
  const [input, setInput] = useState(''), [submitted, setSubmitted] = useState('');
  const response = useMemo(() => {
    if (!submitted) return null;
    try { return { view: helperView(submitted, catalog, markets) }; }
    catch { return { error: 'The helper could not read the loaded markets. Pull to refresh and try again.' }; }
  }, [submitted, catalog, markets]);
  const view = response && 'view' in response ? response.view : undefined;
  const submit = () => setSubmitted(input.trim());
  return <View style={{ marginTop: 16 }}>
    <Text accessibilityRole="header" style={ui.section}>Hedge helper</Text>
    <Text style={[ui.body, { marginTop: 6 }]}>Describe your city, weather risk, dates and the most you can pay. You can also name a strike, like over 10 mm. We look for one trade in the markets below.</Text>
    <TextInput accessibilityLabel="Describe your weather hedge" value={input} onChangeText={t => { setInput(t); setSubmitted(''); }} onSubmitEditing={submit} returnKeyType="search" maxLength={2000} multiline blurOnSubmit placeholder={HELPER_PLACEHOLDER} placeholderTextColor={C.dryText} style={[ui.body, { color: C.fg, marginTop: 12, minHeight: 72, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, backgroundColor: C.surface1, textAlignVertical: 'top' }]}/>
    <LinePressable accessibilityRole="button" disabled={busy || !input.trim()} onPress={submit} style={[ui.cta, { marginTop: 10 }, (busy || !input.trim()) && { backgroundColor: C.surface2 }]}><Text style={ui.ctaText}>Find a trade</Text></LinePressable>
    <Text style={s.note}>{HELPER_NOTE}</Text>
    <View accessibilityLiveRegion="polite">
      {response && 'error' in response ? <Text accessibilityRole="alert" style={s.note}>{response.error}</Text> : null}
      {view ? <>
        <Text style={[ui.label, { marginTop: 14, marginBottom: 6 }]}>Parsed request</Text>
        <Group>{view.parsed.map((r, i) => <TicketRow key={r.label} {...r} divider={i > 0}/>)}</Group>
        <Text style={[ui.body, { marginTop: 10 }]}>{view.message}</Text>
        {view.issues.map(issue => <Text key={issue} style={s.note}>• {issue}</Text>)}
        {view.suggestion ? <Group style={{ marginTop: 12, paddingTop: 14 }}>
          <View style={{ paddingHorizontal: 14 }}><Text style={ui.figure}>{view.suggestion.title}</Text><Text style={[ui.label, { marginTop: 4 }]}>{view.suggestion.subline}</Text></View>
          {view.suggestion.rows.map((r, i) => <TicketRow key={r.label} {...r} divider={i > 0}/>)}
          <View style={{ paddingHorizontal: 14, paddingBottom: 14 }}>
            <Text style={s.note}>{view.suggestion.reason}</Text>
            <Text style={s.note}>This is a suggestion. The trade screen shows the latest quote, and nothing is sent until you approve in your wallet.</Text>
            <LinePressable accessibilityRole="button" disabled={busy} onPress={() => onReview(view.suggestion!)} style={[ui.cta, { marginTop: 12 }, busy && { backgroundColor: C.surface2 }]}><Text style={ui.ctaText}>Review this trade</Text></LinePressable>
          </View>
        </Group> : null}
        {view.closest.length ? <>
          <Text style={[ui.label, { marginTop: 14, marginBottom: 6 }]}>Closest markets</Text>
          <Group>{view.closest.map((c, i) => <View key={c.key} style={{ paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: C.divider }}>
            <Text style={ui.figure}>{c.title}</Text><Text style={[ui.label, { marginTop: 2 }]}>{c.subline}</Text><Text style={[ui.label, { marginTop: 2 }]}>{c.status}</Text>
            {c.differences.map(d => <Text key={d} style={[ui.label, { marginTop: 2 }]}>{d}</Text>)}
          </View>)}</Group>
        </> : null}
      </> : null}
    </View>
  </View>;
}
