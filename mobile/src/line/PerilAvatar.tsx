import { View } from "react-native";
import { CloudRain, Snowflake, Wind, Sun, ThermometerSimple } from "phosphor-react-native";
import { lineTokens as C } from "../../../shared/ui-tokens.ts";
import type { PerilId } from "../../../shared/ui-types.ts";

const glyphs = { rain: CloudRain, snow: Snowflake, wind: Wind, heat: Sun, cold: ThermometerSimple };
export const perilGlyphSize = { 24: 14, 32: 18, 36: 20, 40: 22, 44: 24 } as const;

/** The Phosphor Bold mark used by both the resting avatar and the selected one-shot. */
export function PerilGlyph({ peril, size, color }: { peril: PerilId; size: keyof typeof perilGlyphSize; color?: string }) {
  const Glyph = glyphs[peril];
  return <Glyph size={perilGlyphSize[size]} color={color ?? C[peril]} weight="bold" />;
}

export function PerilAvatar({ peril, size = 40 }: { peril: PerilId; size?: keyof typeof perilGlyphSize }) {
  return <View accessible={false} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.avatarFill[peril], alignItems: "center", justifyContent: "center" }}><PerilGlyph peril={peril} size={size} /></View>;
}
