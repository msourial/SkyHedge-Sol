import { Text, View } from "react-native";
import type { PerilId } from "../../../shared/ui-types.ts";
import { comparisonPhrase, perilLabel } from "../../../shared/pm-amm/peril.ts";
import { OPENS_SOON_NOTE, proposedFor } from "../../../shared/pm-amm/proposed-perils.ts";
import { lineTokens as C } from "../../../shared/ui-tokens.ts";
import { Group, ui } from "../line/primitives.tsx";
import { protectStyles as s } from "../line/ProtectLine.tsx";
import { formatTrigger } from "./display-units.ts";

/** Proposed strikes only. Chance, cost, and payout stay blank until a catalog premium exists. */
export function SoonLadder({ city, peril }: { city: string; peril: PerilId; solUsd?: number | null }) {
  const rows = proposedFor(city, peril);
  const dash = { color: C.dryText };
  return <View>
    <Text style={[ui.body, { marginTop: 8 }]}>{OPENS_SOON_NOTE}</Text>
    <Text style={[ui.label, { marginTop: 4 }]}>{perilLabel(peril)} {comparisonPhrase(peril)} the trigger. These rows are not Devnet markets.</Text>
    <Group style={s.chain}>
      <View style={s.chainHead}>{["Trigger", "Chance", "Price / 100 mUSDC", "Multiple"].map((label, i) => <Text key={label} style={[ui.label, { flex: i === 0 ? 1.25 : 1, textAlign: i === 0 ? "left" : "right" }]}>{label}</Text>)}</View>
      {rows.map((spec) => {
        const shown = formatTrigger(spec.city, peril, spec.thresholdTenths / 10);
        return <View key={spec.thresholdTenths} style={[s.row, { minHeight: 56 }]}>
          <View style={{ flex: 1.25 }}><Text style={ui.figure}>{shown.label}</Text></View>
          <Text style={[ui.figure, { flex: 1, textAlign: "right" }, dash]}>—</Text>
          <Text style={[ui.figure, { flex: 1, textAlign: "right" }, dash]}>—</Text>
          <Text style={[ui.figure, { flex: 1, textAlign: "right" }, dash]}>—</Text>
        </View>;
      })}
    </Group>
  </View>;
}
