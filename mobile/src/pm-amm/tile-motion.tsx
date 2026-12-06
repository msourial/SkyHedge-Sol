import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import Svg, { Circle, Line, Rect } from "react-native-svg";
import { lineTokens as C } from "../../../shared/ui-tokens.ts";
import type { PerilId } from "../../../shared/ui-types.ts";
import { useReducedMotion } from "../liquid-glass.tsx";
import { PerilAvatar } from "../line/PerilAvatar.tsx";

const ALine = Animated.createAnimatedComponent(Line);
const ARect = Animated.createAnimatedComponent(Rect);
const easeIn = Easing.in(Easing.cubic);
const easeOut = Easing.out(Easing.cubic);
const easeInOut = Easing.inOut(Easing.cubic);

const HEAT_RAYS = [0, 45, 90, 135, 180, 225, 270, 315];
const styles = StyleSheet.create({ glyph: { width: 24, height: 24 } });

/**
 * Start a one-shot only after Fabric has mounted the view. Writing a shared value in the mount effect
 * makes Reanimated push props to a view that does not exist yet and log ten failed
 * synchronouslyUpdateUIProps retries (one thrown exception each) on the UI thread.
 */
function useAfterMount(start: () => void, deps: readonly unknown[]) {
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(start); });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

function RainArt({ color, play }: { color: string; play: boolean }) {
  return <Svg width={24} height={24} viewBox="0 0 24 24">
    <Circle cx={9} cy={10} r={3.2} fill={color} />
    <Circle cx={13.5} cy={9} r={3.6} fill={color} />
    <Circle cx={12} cy={11.2} r={2.4} fill={color} />
    {[7.5, 12, 16.5].map((x, index) => <Drop key={x} x={x} color={color} delay={index * 80} play={play} />)}
  </Svg>;
}

function Drop({ x, color, delay, play }: { x: number; color: string; delay: number; play: boolean }) {
  const shift = useSharedValue(0);
  const opacity = useSharedValue(1);
  useAfterMount(() => {
    if (!play) return;
    opacity.value = withDelay(delay, withTiming(0, { duration: 360, easing: easeIn }, (finished) => {
      "worklet";
      if (finished) { shift.value = 0; opacity.value = 1; }
    }));
    shift.value = withDelay(delay, withTiming(3, { duration: 360, easing: easeIn }));
  }, [delay, opacity, play, shift]);
  const props = useAnimatedProps(() => ({ y1: 15 + shift.value, y2: 19 + shift.value, opacity: opacity.value }));
  return <ALine animatedProps={props} x1={x} x2={x} stroke={color} strokeWidth={1.8} strokeLinecap="round" />;
}

/**
 * Never animate a string `transform` on an SVG node. Reanimated 4 routes it through its CSS
 * transform parser, which calls a non-worklet callback on the UI runtime and crashes
 * ("Tried to synchronously call a Remote Function"). Rotate and scale a native View with an
 * array transform instead. The glyph is 24x24, so the View centre is the SVG centre.
 */
function SnowArt({ color, play }: { color: string; play: boolean }) {
  const turn = useSharedValue(0);
  const sway = useSharedValue(0);
  useAfterMount(() => {
    if (!play) return;
    turn.value = withTiming(30, { duration: 700, easing: easeInOut });
    sway.value = withTiming(1, { duration: 700, easing: easeInOut });
  }, [play, sway, turn]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: sway.value }, { rotate: `${turn.value}deg` }] }));
  return <Animated.View style={[styles.glyph, style]}>
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Line x1={12} y1={5} x2={12} y2={19} stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Line x1={5} y1={12} x2={19} y2={12} stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Line x1={7} y1={7} x2={17} y2={17} stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Line x1={17} y1={7} x2={7} y2={17} stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  </Animated.View>;
}

function WindArt({ color, play }: { color: string; play: boolean }) {
  return <Svg width={24} height={24} viewBox="0 0 24 24">
    {[8, 12, 16].map((y, index) => <Gust key={y} y={y} color={color} delay={index * 60} play={play} />)}
  </Svg>;
}

function Gust({ y, color, delay, play }: { y: number; color: string; delay: number; play: boolean }) {
  const offset = useSharedValue(play ? 16 : 0);
  useAfterMount(() => {
    if (!play) return;
    offset.value = withDelay(delay, withTiming(0, { duration: 500, easing: easeOut }));
  }, [delay, offset, play]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: offset.value }));
  return <ALine animatedProps={props} x1={4} x2={20} y1={y} y2={y} stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeDasharray="16 16" />;
}

function HeatArt({ color, play }: { color: string; play: boolean }) {
  const scale = useSharedValue(play ? 0.85 : 1);
  const opacity = useSharedValue(play ? 0.6 : 1);
  useAfterMount(() => {
    if (!play) return;
    scale.value = withTiming(1, { duration: 320, easing: easeOut });
    opacity.value = withTiming(1, { duration: 320, easing: easeOut });
  }, [opacity, play, scale]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));
  return <View style={styles.glyph}>
    <Svg width={24} height={24} viewBox="0 0 24 24"><Circle cx={12} cy={12} r={3.2} fill={color} /></Svg>
    <Animated.View style={[styles.glyph, StyleSheet.absoluteFill, style]}>
      <Svg width={24} height={24} viewBox="0 0 24 24">
        {HEAT_RAYS.map((angle) => <Line key={angle} x1={12} y1={3.2} x2={12} y2={6.2} stroke={color} strokeWidth={1.7} strokeLinecap="round" transform={`rotate(${angle} 12 12)`} />)}
      </Svg>
    </Animated.View>
  </View>;
}

function ColdArt({ color, play }: { color: string; play: boolean }) {
  const level = useSharedValue(play ? 1 : 0.7);
  useAfterMount(() => {
    if (!play) return;
    level.value = withTiming(0.7, { duration: 500, easing: easeInOut });
  }, [level, play]);
  const props = useAnimatedProps(() => ({ y: 18 - 9 * level.value, height: 9 * level.value }));
  return <Svg width={24} height={24} viewBox="0 0 24 24">
    <Rect x={10} y={4} width={4} height={14} rx={2} stroke={color} strokeWidth={1.6} fill="none" />
    <Circle cx={12} cy={18} r={3.1} stroke={color} strokeWidth={1.6} fill="none" />
    <ARect animatedProps={props} x={11} width={2} rx={1} fill={color} />
  </Svg>;
}

/** One-shot glyph for the selected tile. At rest the tile keeps the Phosphor mark. */
export function SelectedPeril({ peril, size }: { peril: PerilId; size: 24 | 32 | 36 | 40 | 44 }) {
  const reduced = useReducedMotion();
  if (reduced) return <PerilAvatar peril={peril} size={size} />;
  const color = peril === "snow" ? C.snow : peril === "wind" ? C.wind : peril === "heat" ? C.heat : peril === "cold" ? C.cold : C.rain;
  const art = peril === "snow" ? <SnowArt color={color} play />
    : peril === "wind" ? <WindArt color={color} play />
    : peril === "heat" ? <HeatArt color={color} play />
    : peril === "cold" ? <ColdArt color={color} play />
    : <RainArt color={color} play />;
  return <View accessible={false} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.avatarFill[peril], alignItems: "center", justifyContent: "center" }}>{art}</View>;
}

/** Selection border fades in. Reduced motion changes the border with no other motion. */
export function TileBorder({ selected }: { selected: boolean }) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    if (reduced) { opacity.value = selected ? 1 : 0; return; }
    opacity.value = withTiming(selected ? 1 : 0, { duration: 150 });
  }, [opacity, reduced, selected]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: C.radius.tile, borderWidth: 1.5, borderColor: C.fg }, style]} />;
}
