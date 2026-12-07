import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { lineTokens as C } from "../../../shared/ui-tokens.ts";
import type { PerilId } from "../../../shared/ui-types.ts";
import { useReducedMotion } from "../liquid-glass.tsx";
import { PerilAvatar, PerilGlyph, perilGlyphSize } from "../line/PerilAvatar.tsx";

const easeIn = Easing.in(Easing.cubic);
const easeOut = Easing.out(Easing.cubic);
const easeInOut = Easing.inOut(Easing.cubic);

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

function Shot({ peril, size, color, style }: { peril: PerilId; size: keyof typeof perilGlyphSize; color: string; style: object }) {
  const mark = perilGlyphSize[size];
  return <Animated.View style={[{ width: mark, height: mark, alignItems: "center", justifyContent: "center" }, style]}>
    <PerilGlyph peril={peril} size={size} color={color} />
  </Animated.View>;
}

function RainShot({ size, color, play }: { size: keyof typeof perilGlyphSize; color: string; play: boolean }) {
  const y = useSharedValue(0);
  useAfterMount(() => {
    if (!play) return;
    y.value = withTiming(3, { duration: 360, easing: easeIn }, (finished) => {
      "worklet";
      if (finished) y.value = withTiming(0, { duration: 200, easing: easeOut });
    });
  }, [play, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Shot peril="rain" size={size} color={color} style={style} />;
}

/**
 * Never animate a string `transform` on an SVG node. Reanimated 4 routes it through its CSS
 * transform parser, which calls a non-worklet callback on the UI runtime and crashes
 * ("Tried to synchronously call a Remote Function"). Rotate and scale a native View with an
 * array transform instead.
 */
function SnowShot({ size, color, play }: { size: keyof typeof perilGlyphSize; color: string; play: boolean }) {
  const turn = useSharedValue(0);
  const sway = useSharedValue(0);
  useAfterMount(() => {
    if (!play) return;
    turn.value = withTiming(30, { duration: 700, easing: easeInOut });
    sway.value = withTiming(1, { duration: 700, easing: easeInOut });
  }, [play, sway, turn]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: sway.value }, { rotate: `${turn.value}deg` }] }));
  return <Shot peril="snow" size={size} color={color} style={style} />;
}

function WindShot({ size, color, play }: { size: keyof typeof perilGlyphSize; color: string; play: boolean }) {
  const x = useSharedValue(play ? 8 : 0);
  useAfterMount(() => {
    if (!play) return;
    x.value = withTiming(0, { duration: 500, easing: easeOut });
  }, [play, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return <Shot peril="wind" size={size} color={color} style={style} />;
}

function HeatShot({ size, color, play }: { size: keyof typeof perilGlyphSize; color: string; play: boolean }) {
  const scale = useSharedValue(play ? 0.85 : 1);
  const opacity = useSharedValue(play ? 0.6 : 1);
  useAfterMount(() => {
    if (!play) return;
    scale.value = withTiming(1, { duration: 320, easing: easeOut });
    opacity.value = withTiming(1, { duration: 320, easing: easeOut });
  }, [opacity, play, scale]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));
  return <Shot peril="heat" size={size} color={color} style={style} />;
}

function ColdShot({ size, color, play }: { size: keyof typeof perilGlyphSize; color: string; play: boolean }) {
  const y = useSharedValue(0);
  useAfterMount(() => {
    if (!play) return;
    y.value = withTiming(2, { duration: 500, easing: easeInOut });
  }, [play, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Shot peril="cold" size={size} color={color} style={style} />;
}

const shots = { rain: RainShot, snow: SnowShot, wind: WindShot, heat: HeatShot, cold: ColdShot };

/** One-shot of the same Phosphor Bold glyph the resting tile uses. */
export function SelectedPeril({ peril, size }: { peril: PerilId; size: 24 | 32 | 36 | 40 | 44 }) {
  const reduced = useReducedMotion();
  if (reduced) return <PerilAvatar peril={peril} size={size} />;
  const Art = shots[peril];
  return <View accessible={false} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.avatarFill[peril], alignItems: "center", justifyContent: "center" }}>
    <Art size={size} color={C[peril]} play />
  </View>;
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
