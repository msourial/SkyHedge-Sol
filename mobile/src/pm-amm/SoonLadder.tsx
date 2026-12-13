import { Text, View } from "react-native";
import type { PerilId } from "../../../shared/ui-types.ts";
import { comparisonPhrase, perilLabel } from "../../../shared/pm-amm/peril.ts";
import { OPENS_SOON_NOTE, proposedFor } from "../../../shared/pm-amm/proposed-perils.ts";
import { lineTokens as C } from "../../../shared/ui-tokens.ts";
import { Group, ui } from "../line/primitives.tsx";
import { protectStyles as s } from "../line/ProtectLine.tsx";
import { strikeSol } from "../../../shared/coingecko/convert.ts";
import { formatTrigger } from "./display-units.ts";

/** Proposed strikes only. Chance and price stay blank until a catalog market exists. */
export function SoonLadder({ city, peril, solUsd }: { city: string; peril: PerilId; solUsd: number | null }) {
  const rows = proposedFor(city, peril);
  return <View>
    <Text style={[ui.body, { marginTop: 8 }]}>{OPENS_SOON_NOTE}</Text>
    <Text style={[ui.label, { marginTop: 4 }]}>{perilLabel(peril)} {comparisonPhrase(peril)} the trigger. These rows are not Devnet markets.</Text>
    <Group style={s.chain}>
      <View style={s.chainHead}>{["Trigger", "Chance", "Price / 100", "Multiple"].map((label, i) => <Text key={label} style={[ui.label, { flex: i === 0 ? 1.25 : 1, textAlign: i === 0 ? "left" : "right" }]}>{label}</Text>)}</View>
      {rows.map((spec) => {
        const shown = formatTrigger(spec.city, peril, spec.thresholdTenths / 10);
        const sol = strikeSol(null, solUsd);
        return <View key={spec.thresholdTenths} style={[s.row, { minHeight: 56 }]}>
          <View style={{ flex: 1.25 }}><Text style={ui.figure}>{shown.label}</Text><Text style={ui.label}>Soon</Text></View>
          <Text style={[ui.figure, { flex: 1, textAlign: "right", color: C.dryText }]}>—</Text>
          <View style={{ flex: 1, alignItems: "flex-end" }}><Text style={[ui.figure, { color: C.dryText }]}>—</Text><Text style={ui.label}>{sol.cost}</Text><Text style={ui.label}>{sol.payout === "—" ? "—" : `pays ${sol.payout}`}</Text></View>
          <Text style={[ui.figure, { flex: 1, textAlign: "right", color: C.dryText }]}>—</Text>
        </View>;
      })}
    </Group>
  </View>;
}
