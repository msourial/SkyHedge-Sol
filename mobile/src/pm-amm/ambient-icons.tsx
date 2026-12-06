import { useEffect, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import Svg, { Circle, Line } from "react-native-svg";
import { lineTokens as C } from "../../../shared/ui-tokens.ts";
import type { PerilId } from "../../../shared/ui-types.ts";
import { useReducedMotion } from "../liquid-glass.tsx";

function useLoop(duration: number, reduced: boolean, delay = 0) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) { value.setValue(0); return; }
    const cycle = Animated.timing(value, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true });
    const animation = Animated.sequence([Animated.delay(delay), Animated.loop(cycle)]);
    animation.start();
    return () => animation.stop();
  }, [delay, duration, reduced, value]);
  return value;
}

function RainGlyph({ color, reduced, delay, amp }: { color: string; reduced: boolean; delay: number; amp: number }) {
  const fall = useLoop(1100, reduced, delay);
  return <View style={{ width: 22, height: 22 }}>
    {[0, 1, 2].map((drop) => <Animated.View key={drop} style={{ position: "absolute", left: 3 + drop * 6, transform: [{ translateY: fall.interpolate({ inputRange: [0, 1], outputRange: [-8, 8 + 8 * amp] }) }] }}>
      <Svg width={6} height={8}><Circle cx={3} cy={4} r={2.2} fill={color} /></Svg>
    </Animated.View>)}
  </View>;
}

function SnowGlyph({ color, reduced, delay, amp }: { color: string; reduced: boolean; delay: number; amp: number }) {
  const drift = useLoop(2400, reduced, delay);
  return <View style={{ width: 22, height: 22 }}>
    {[0, 1, 2].map((flake) => <Animated.View key={flake} style={{ position: "absolute", left: 2 + flake * 6, transform: [
      { translateY: drift.interpolate({ inputRange: [0, 1], outputRange: [-6, 10 + 6 * amp] }) },
      { translateX: drift.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, (flake % 2 ? 3 : -3) * amp, 0] }) },
    ] }}>
      <Svg width={8} height={8}><Circle cx={4} cy={4} r={2} fill={color} /></Svg>
    </Animated.View>)}
  </View>;
}

function WindGlyph({ color, reduced, delay, amp }: { color: string; reduced: boolean; delay: number; amp: number }) {
  const streak = useLoop(900, reduced, delay);
  return <View style={{ width: 22, height: 22, overflow: "hidden" }}>
    {[0, 1, 2].map((line) => <Animated.View key={line} style={{ position: "absolute", top: 4 + line * 6, transform: [{ translateX: streak.interpolate({ inputRange: [0, 1], outputRange: [-16, 10 + 10 * amp] }) }] }}>
      <Svg width={16} height={3}><Line x1={0} y1={1.5} x2={16} y2={1.5} stroke={color} strokeWidth={2} strokeLinecap="round" /></Svg>
    </Animated.View>)}
  </View>;
}

function HeatGlyph({ color, reduced, delay, amp }: { color: string; reduced: boolean; delay: number; amp: number }) {
  const spin = useLoop(4800, reduced, delay);
  const pulse = useLoop(1800, reduced, delay);
  return <Animated.View style={{ width: 22, height: 22, alignItems: "center", justifyContent: "center", transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }, { scale: pulse.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.92, 1 + 0.14 * amp, 0.92] }) }] }}>
    <Svg width={22} height={22}>
      <Circle cx={11} cy={11} r={4} fill={color} />
      {[0, 45, 90, 135].map((angle) => <Line key={angle} x1={11} y1={2} x2={11} y2={5} stroke={color} strokeWidth={1.6} strokeLinecap="round" transform={`rotate(${angle} 11 11)`} />)}
    </Svg>
  </Animated.View>;
}

function ColdGlyph({ color, reduced, delay }: { color: string; reduced: boolean; delay: number; amp: number }) {
  const shimmer = useLoop(1600, reduced, delay);
  return <View style={{ width: 22, height: 22, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
    <Svg width={22} height={22}>
      <Line x1={11} y1={3} x2={11} y2={19} stroke={color} strokeWidth={1.6} strokeLinecap="round" />
      <Line x1={5} y1={7} x2={17} y2={15} stroke={color} strokeWidth={1.6} strokeLinecap="round" />
      <Line x1={17} y1={7} x2={5} y2={15} stroke={color} strokeWidth={1.6} strokeLinecap="round" />
    </Svg>
    {reduced ? null : <Animated.View pointerEvents="none" style={{ position: "absolute", width: 8, top: 0, bottom: 0, backgroundColor: "rgba(242,245,248,0.55)", transform: [{ translateX: shimmer.interpolate({ inputRange: [0, 1], outputRange: [-14, 18] }) }] }} />}
  </View>;
}

/** Looping weather mark. The circular fill matches the existing avatar. */
export function AmbientMark({ peril, size = 40, phase = 0, strong = false }: { peril: PerilId; size?: number; phase?: number; strong?: boolean }) {
  const reduced = useReducedMotion();
  const color = peril === "snow" ? C.snow : peril === "wind" ? C.wind : peril === "heat" ? C.heat : peril === "cold" ? C.cold : C.rain;
  const motion = { color, reduced, delay: phase, amp: strong ? 1.6 : 1 };
  const glyph = peril === "snow" ? <SnowGlyph {...motion} />
    : peril === "wind" ? <WindGlyph {...motion} />
    : peril === "heat" ? <HeatGlyph {...motion} />
    : peril === "cold" ? <ColdGlyph {...motion} />
    : <RainGlyph {...motion} />;
  return <View accessible={false} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.avatarFill[peril], alignItems: "center", justifyContent: "center", overflow: "hidden" }}>{glyph}</View>;
}

/** Slow sky drift behind the Markets hero. Stays inside the card. */
export function SkyDrift() {
  const reduced = useReducedMotion();
  const drift = useLoop(7000, reduced);
  const shift = drift.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-18, 18, -18] });
  if (reduced) return null;
  return <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, transform: [{ translateX: shift }] }}>
    <View style={{ position: "absolute", width: 200, height: 200, borderRadius: 100, backgroundColor: C.glacier, opacity: 0.14, top: -80, right: -50 }} />
    <View style={{ position: "absolute", width: 160, height: 160, borderRadius: 80, backgroundColor: C.wind, opacity: 0.12, bottom: -70, left: -40 }} />
  </Animated.View>;
}
