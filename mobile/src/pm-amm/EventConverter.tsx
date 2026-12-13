import { useEffect, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { HEDGE_CITIES, type HedgeCity } from "../../../shared/coingecko/cities.ts";
import { hedgeTotals } from "../../../shared/coingecko/convert.ts";
import { lineTokens as C } from "../../../shared/ui-tokens.ts";
import { Group, ui } from "../line/primitives.tsx";
import { LinePressable } from "../line/pressable.tsx";
import { cityFromGps } from "./gps-city.ts";

const PEG = "Devnet mUSDC is a test token, treated as 1 USD here.";

const PROPOSED_DATES = "2026-12-21 – 2026-12-23";

export function EventConverter({ city, dateLabel, pricePer100Musdc, solUsd, offline }: {
  city: string;
  dateLabel: string;
  pricePer100Musdc: number | null;
  solUsd: number | null;
  offline: boolean;
}) {
  const initial = HEDGE_CITIES.some((row) => row.name === city) ? city as HedgeCity : "New York";
  const dates = dateLabel === PROPOSED_DATES ? [dateLabel] : [dateLabel, PROPOSED_DATES];
  const [date, setDate] = useState(dateLabel);
  const [picked, setPicked] = useState<HedgeCity>(initial);
  const [gps, setGps] = useState<string | null>(null);
  const [amount, setAmount] = useState("100");
  useEffect(() => { void cityFromGps().then((next) => { if (next) { setPicked(next); setGps("From your location"); } }); }, []);
  const parsed = /^\d+(\.\d{1,6})?$/.test(amount) ? Number(amount) : null;
  const priced = date === dateLabel && picked === city ? pricePer100Musdc : null;
  const totals = parsed == null ? null : hedgeTotals({ amountMusdc: parsed, pricePer100Musdc: priced, solUsd });
  const money = (value: number | null) => value == null ? "—" : value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return <View style={{ marginTop: 20 }}>
    <Text style={ui.section}>Event payout</Text>
    <Text style={[ui.label, { marginTop: 6 }]}>{gps ?? "Choose a city and a date"}</Text>
    <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
      {dates.map((label) => <LinePressable key={label} accessibilityRole="button" accessibilityState={{ selected: date === label }} onPress={() => setDate(label)} style={{ flex: 1, minHeight: 44, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: date === label ? C.bgRaised : C.surface1 }}>
        <Text style={[ui.label, { fontFamily: "Inter_650", color: C.fg }]}>{label}</Text>
      </LinePressable>)}
    </View>
    <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
      {HEDGE_CITIES.map((row) => <LinePressable key={row.name} accessibilityRole="button" accessibilityState={{ selected: picked === row.name }} onPress={() => { setPicked(row.name); setGps(null); }} style={{ flex: 1, minHeight: 44, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: picked === row.name ? C.bgRaised : C.surface1 }}>
        <Text style={[ui.label, { fontFamily: "Inter_650", color: C.fg }]}>{row.name}</Text>
      </LinePressable>)}
    </View>
    <Text style={[ui.label, { marginTop: 12 }]}>Hedge amount, mUSDC</Text>
    <TextInput accessibilityLabel="Hedge amount, mUSDC" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} placeholder="100" placeholderTextColor={C.dryText} style={[ui.figure, { minHeight: 48, marginTop: 6, paddingHorizontal: 16, borderRadius: 16, backgroundColor: C.surface1 }]} />
    <Group style={{ marginTop: 12 }}>
      {([
        ["Cost", totals ? `${money(totals.costMusdc)} mUSDC` : "—", false],
        ["Cost in SOL", totals?.costSol ?? "—", false],
        ["Payout", totals ? `${money(totals.payoutMusdc)} mUSDC` : "—", false],
        ["Payout in SOL", totals?.payoutSol ?? "—", true],
      ] as const).map(([label, value, yellow], index) => <View key={label} style={{ minHeight: 52, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: index ? 1 : 0, borderTopColor: "rgba(169,180,194,0.10)" }}>
        <Text style={ui.label}>{label}</Text>
        <Text style={[ui.figure, yellow ? { color: C.slicker } : null]}>{value}</Text>
      </View>)}
    </Group>
    <Text style={[ui.label, { marginTop: 8 }]}>Prices by CoinGecko. {PEG}{offline ? " SOL price offline." : ""}</Text>
  </View>;
}
