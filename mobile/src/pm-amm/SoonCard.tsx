import { Text, View } from "react-native";
import { lineTokens as C } from "../../../shared/ui-tokens.ts";
import type { PerilId } from "../../../shared/ui-types.ts";
import { F } from "../theme.ts";
import { PerilAvatar } from "../line/PerilAvatar.tsx";
import { LinePressable } from "../line/pressable.tsx";
import { marketStyles as ms } from "../line/MarketsLine.tsx";
import { ui } from "../line/primitives.tsx";
import { perilSoonCopy } from "./demo-copy.ts";

/** Empty peril card. Same surface, avatar, and light-blue pill as the Markets hero. */
export function SoonCard({ peril, city, notified, onRain, onNotify, embedded = false }: { peril: string; city: string; notified: boolean; onRain: () => void; onNotify: () => void; embedded?: boolean }) {
  const id = peril.toLowerCase() as PerilId;
  const glyph = id === "wind" || id === "snow" || id === "heat" || id === "cold" ? id : "wind";
  const body = <>
    {embedded ? null : <View style={ms.heroHeader}><PerilAvatar peril={glyph} size={44}/><View style={ms.rowMain}><Text style={ms.cardTitle}>Not available yet</Text><Text style={ms.label}>{perilSoonCopy(peril, city)}</Text></View></View>}
    {embedded ? <PerilAvatar peril={glyph} size={44}/> : null}
    <Text style={[ui.body, { marginTop: 8 }]}>{peril} is not in the Devnet catalog for {city}. The rain markets in {city} are the ones you can open.</Text>
    <LinePressable accessibilityRole="button" onPress={onRain} style={ms.cta}><Text style={ms.ctaText}>See live rain market</Text></LinePressable>
    <LinePressable accessibilityRole="button" onPress={onNotify} style={{ minHeight: 48, alignItems: "center", justifyContent: "center" }}><Text style={{ fontFamily: F.bodySemi, fontSize: 15, color: C.glacier }}>{notified ? "Saved on this phone" : "Notify me"}</Text></LinePressable>
    {notified ? <Text style={ms.note}>This build does not send alerts.</Text> : null}
  </>;
  return embedded ? <View style={{ paddingBottom: 4 }}>{body}</View> : <View style={ms.hero}>{body}</View>;
}
