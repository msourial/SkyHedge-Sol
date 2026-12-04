import { ScrollView, Text, View } from "react-native";
import { PERILS } from "../../../shared/peril-registry.ts";
import { lineTokens as C } from "../../../shared/ui-tokens.ts";
import type { PerilId } from "../../../shared/ui-types.ts";
import { F } from "../theme.ts";
import { PerilAvatar } from "../line/PerilAvatar.tsx";
import { LinePressable } from "../line/pressable.tsx";
import { chipColor, type ChipTone } from "./catalog-view.ts";
import { PERIL_ORDER, perilSoonCopy } from "./demo-copy.ts";

/** Fixed-width chips. The row scrolls so labels are not clipped at 360px. */
export function PerilScroll({ value, onChange, toneFor }: { value: PerilId; onChange: (id: PerilId) => void; toneFor: (id: PerilId) => ChipTone }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 8 }}>
    {PERIL_ORDER.map((id) => {
      const label = PERILS.find((peril) => peril.id === id)?.label ?? id;
      const tone = toneFor(id);
      const on = id === value;
      const status = tone === "live" ? "Live" : tone === "soon" ? "Soon" : "Closed";
      return <LinePressable key={id} accessibilityRole="tab" accessibilityLabel={`${label}, ${status}`} accessibilityState={{ selected: on }} onPress={() => onChange(id)} style={{ width: 88, minHeight: 76, borderRadius: 16, backgroundColor: on ? C.bgRaised : C.surface1, alignItems: "center", justifyContent: "center", gap: 4, borderWidth: on ? 1.5 : 0, borderColor: C.fg }}>
        <PerilAvatar peril={id} size={24}/>
        <Text numberOfLines={1} style={{ fontFamily: F.bodySemi, fontSize: 13, lineHeight: 16, color: C.fg }}>{label}</Text>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: chipColor(tone) }}/>
      </LinePressable>;
    })}
  </ScrollView>;
}

export function SoonCard({ peril, city, notified, onRain, onNotify }: { peril: string; city: string; notified: boolean; onRain: () => void; onNotify: () => void }) {
  const id = peril.toLowerCase() as PerilId;
  return <View style={{ marginTop: 16, padding: 16, borderRadius: 20, backgroundColor: C.surface1, gap: 8 }}>
    <PerilAvatar peril={id === "wind" || id === "snow" || id === "heat" || id === "cold" ? id : "wind"} size={44}/>
    <Text style={{ fontFamily: F.bodySemi, fontSize: 17, lineHeight: 24, color: C.fg }}>{perilSoonCopy(peril, city)}</Text>
    <Text style={{ fontFamily: F.body, fontSize: 15, lineHeight: 22, color: C.fg2 }}>{peril} is not in the Devnet catalog for {city}. The rain markets in {city} are the ones you can open.</Text>
    <LinePressable accessibilityRole="button" onPress={onRain} style={{ minHeight: 48, borderRadius: 999, backgroundColor: C.glacier, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 }}><Text style={{ fontFamily: F.bodyBold, fontSize: 16, color: C.onGlacier }}>See live rain market</Text></LinePressable>
    <LinePressable accessibilityRole="button" onPress={onNotify} style={{ minHeight: 48, alignItems: "center", justifyContent: "center" }}><Text style={{ fontFamily: F.bodySemi, fontSize: 15, color: C.glacier }}>{notified ? "Saved on this phone" : "Notify me"}</Text></LinePressable>
    {notified ? <Text style={{ fontFamily: F.body, fontSize: 13, lineHeight: 18, color: C.fg2 }}>This build does not send alerts.</Text> : null}
  </View>;
}
