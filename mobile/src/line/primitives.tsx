import type { ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { CaretDown, CaretRight } from "phosphor-react-native";
import { PERILS } from "../../../shared/peril-registry.ts";
import { lineTokens as C } from "../../../shared/ui-tokens.ts";
import type { PerilId } from "../../../shared/ui-types.ts";
import { MARKETING_SHOTS } from "../marketing.ts";
import { F } from "../theme.ts";
import { PerilAvatar } from "./PerilAvatar.tsx";
import { LinePressable } from "./pressable.tsx";
export const lineType = { fontFamily: F.body, fontVariant: ["tabular-nums" as const] };
export const ui = StyleSheet.create({
  label: { ...lineType, fontSize: 13, lineHeight: 16, color: C.fg2 },
  body: { ...lineType, fontSize: 15, lineHeight: 21, color: C.fg2 },
  figure: { ...lineType, fontFamily: "Inter_650", color: C.fg, fontSize: 16, lineHeight: 22 },
  section: { ...lineType, fontFamily: F.bodyBold, color: C.fg, fontSize: 19, letterSpacing: -.3 },
  cta: { height: 52, borderRadius: 999, backgroundColor: C.glacier, alignItems: "center", justifyContent: "center" },
  ctaText: { ...lineType, fontFamily: F.bodyBold, fontSize: 16, color: C.onGlacier },
});
export function Pill({ children, devnet = false, compact = false }: { children?: ReactNode; devnet?: boolean; compact?: boolean }) {
  if (devnet && compact && MARKETING_SHOTS) return null;
  return <View style={{ height: devnet && !compact ? 32 : 28, borderRadius: 999, backgroundColor: devnet && !compact ? C.surface1 : C.bgRaised, paddingHorizontal: devnet ? 12 : 10, flexDirection: "row", alignItems: "center", gap: 6 }}>{devnet ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.wind }}/> : null}<Text style={[ui.label, { fontFamily: F.bodySemi }]}>{devnet ? "Devnet" : children}</Text></View>;
}
export function CityPill({ city, onPress }: { city: string; onPress: () => void }) { return <LinePressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Choose city, ${city}`} style={{ minHeight: 48, justifyContent: "center", flexShrink: 1 }}><View style={{ height: 44, borderRadius: 999, backgroundColor: C.surface1, paddingLeft: 6, paddingRight: 14, flexDirection: "row", alignItems: "center", gap: 10 }}><View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: C.bgRaised, alignItems: "center", justifyContent: "center" }}><Text style={[ui.figure, { fontSize: 13 }]}>{city === "New York" ? "NY" : city.split(" ").map(w => w[0]).join("").slice(0,2)}</Text></View><Text numberOfLines={1} style={[ui.figure, { fontSize: 17, letterSpacing: -.3, flexShrink: 1 }]}>{city}</Text><CaretDown size={16} color={C.fg2} weight="bold"/></View></LinePressable>; }
export function PerilTiles({ value, onChange, size = "regular", chips }: { value: PerilId | null; onChange: (p: PerilId) => void; size?: "regular" | "compact" | "xs"; chips?: Partial<Record<PerilId, { status: string; color: string }>> }) {
  const height = chips ? (size === "xs" ? 88 : size === "compact" ? 104 : 120) : size === "xs" ? 56 : size === "compact" ? 72 : 88;
  return <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: 8 }}>{PERILS.map(p => {
    const chip = chips?.[p.id];
    return <LinePressable key={p.id} accessibilityRole="tab" accessibilityLabel={chip ? `${p.label}, ${chip.status}` : p.label} accessibilityState={{ selected: p.id === value }} onPress={() => onChange(p.id)} style={{ flex: 1, height, borderRadius: C.radius.tile, alignItems: "center", justifyContent: "center", gap: size === "xs" ? 2 : 6, backgroundColor: value === p.id ? C.bgRaised : C.surface1 }}><PerilAvatar peril={p.id} size={size === "xs" ? 24 : size === "compact" ? 32 : 36}/><Text style={[ui.label, { fontFamily: F.bodySemi, color: C.fg }]}>{p.label}</Text>{chip ? <Text style={{ fontFamily: F.bodySemi, fontSize: 13, lineHeight: 16, color: chip.color }}>{chip.status}</Text> : null}{value === p.id ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: C.radius.tile, borderWidth: 1.5, borderColor: C.fg }]}/> : null}</LinePressable>;
  })}</View>;
}
export function Group({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) { return <View style={[{ backgroundColor: C.surface1, borderRadius: 20, overflow: "hidden" }, style]}>{children}</View>; }
export function Row({ children, onPress, divider = false, height = 56, style }: { children: ReactNode; onPress?: () => void; divider?: boolean; height?: number; style?: StyleProp<ViewStyle> }) { const content = <>{divider ? <View style={{ position: "absolute", top: 0, left: 14, right: 0, height: 1, backgroundColor: C.divider }}/> : null}{children}</>; const layout: StyleProp<ViewStyle> = [{ minHeight: height, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 10 }, style]; return onPress ? <LinePressable accessibilityRole="button" onPress={onPress} style={layout}>{content}</LinePressable> : <View style={layout}>{content}</View>; }
export function PillSegmented<T extends string | number>({ items, value, onChange, height = 48 }: { items: readonly { value: T; label: string; disabled?: boolean }[]; value: T; onChange: (v: T) => void; height?: number }) {
  // The 40dp header track and 32dp selected fill sit inside full 48dp targets.
  const inset = height === 48 ? 4 : 8;
  return <View style={{ height: 48, borderRadius: 999, paddingHorizontal: 4, flexDirection: "row", gap: 2 }}>
    <View pointerEvents="none" style={{ position: "absolute", top: (48 - height) / 2, bottom: (48 - height) / 2, left: 0, right: 0, borderRadius: 999, backgroundColor: C.surface1 }}/>
    {items.map(i => <LinePressable key={i.value} accessibilityRole="button" accessibilityLabel={i.label} accessibilityState={{ selected: value === i.value, disabled: !!i.disabled }} disabled={i.disabled} onPress={() => onChange(i.value)} style={{ flex: height === 48 ? 1 : undefined, height: 48, paddingHorizontal: height === 48 ? 0 : 14, alignItems: "center", justifyContent: "center" }}>
      {value === i.value ? <View pointerEvents="none" style={{ position: "absolute", top: inset, bottom: inset, left: 0, right: 0, borderRadius: 999, backgroundColor: C.bgRaised }}/> : null}
      <Text style={[ui.label, { fontFamily: height === 48 ? "Inter_650" : F.bodySemi, fontSize: height === 48 ? 15 : 13, color: i.disabled ? C.dryText : value === i.value ? C.fg : C.fg2 }]}>{i.label}</Text>
    </LinePressable>)}
  </View>;
}
export function EqualPair({ loss, gain }: { loss: string; gain: string }) { return <View style={{ flexDirection: "row", gap: 8 }}>{[{ label: "Max loss", value: loss, color: C.heat }, { label: "Max gain", value: gain, color: C.glacier }].map(i => <View key={i.label} style={{ flex: 1, backgroundColor: C.surface2, borderRadius: C.radius.tile, paddingHorizontal: 16, paddingVertical: 14 }}><View style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 20 }}><View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: i.color }}/><Text style={ui.label}>{i.label}</Text></View><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={13 / 24} style={[ui.figure, { fontFamily: F.bodyBold, fontSize: 24, lineHeight: 29, letterSpacing: -.5, marginTop: 4 }]}>{i.value}</Text></View>)}</View>; }
export function LineSheet({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) { return <Modal visible transparent animationType="slide" onRequestClose={onClose}><View style={{ flex: 1, justifyContent: "flex-end" }}><Pressable accessibilityLabel="Close sheet" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(11,18,32,.72)" }]}/><View accessibilityViewIsModal style={{ backgroundColor: C.surface1, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, paddingBottom: 32, maxHeight: "85%" }}><Row><Text style={[ui.section, { flex: 1 }]}>{title}</Text><LinePressable onPress={onClose} style={{ minWidth: 48, minHeight: 48, justifyContent: "center" }}><Text style={ui.figure}>Done</Text></LinePressable></Row><ScrollView style={{ flexShrink: 1 }}>{children}</ScrollView></View></View></Modal>; }
export { CaretRight };
