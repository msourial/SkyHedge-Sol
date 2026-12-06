import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, ScrollView, Text, View } from "react-native";
import { marketsV4Layout as L } from "../../../shared/ui-markets-layout.ts";
import { lineTokens as C } from "../../../shared/ui-tokens.ts";
import { useReducedMotion } from "../liquid-glass.tsx";
import { LinePressable } from "../line/pressable.tsx";
import { F } from "../theme.ts";

/** Premium archetype: no overshoot. Larger moves 400ms, micro feedback 180ms. */
export const premiumEase = Easing.bezier(0.4, 0, 0.2, 1);
export const premiumMotion = { micro: 180, enter: 280, screen: 400, rise: 8, stagger: 40 } as const;

export function FadeRise({ children, index = 0, changeKey }: { children: ReactNode; index?: number; changeKey?: string | number }) {
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  const y = useRef(new Animated.Value(reduced ? 0 : premiumMotion.rise)).current;
  useEffect(() => {
    if (reduced) { opacity.setValue(1); y.setValue(0); return; }
    const delay = Math.min(index, 3) * premiumMotion.stagger;
    opacity.setValue(0);
    y.setValue(premiumMotion.rise);
    const animation = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: premiumMotion.enter, delay, easing: premiumEase, useNativeDriver: true }),
      Animated.timing(y, { toValue: 0, duration: premiumMotion.enter, delay, easing: premiumEase, useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [changeKey, index, opacity, reduced, y]);
  return <Animated.View style={{ opacity, transform: [{ translateY: y }] }}>{children}</Animated.View>;
}

/** Crossfade plus a short rise when a quoted figure changes. Layout stays put. */
export function FigureSwap({ value, style, children }: { value: string; style?: object; children: ReactNode }) {
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(1)).current;
  const y = useRef(new Animated.Value(0)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (reduced) { opacity.setValue(1); y.setValue(0); return; }
    opacity.setValue(0);
    y.setValue(premiumMotion.rise);
    const animation = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: premiumMotion.micro, easing: premiumEase, useNativeDriver: true }),
      Animated.timing(y, { toValue: 0, duration: premiumMotion.micro, easing: premiumEase, useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [opacity, reduced, value, y]);
  return <Animated.View style={[{ opacity, transform: [{ translateY: y }] }, style]}>{children}</Animated.View>;
}

/** Slow opacity pulse for the live Devnet dot. Closed chips do not use this. */
export function LiveDot() {
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduced) { opacity.setValue(1); return; }
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.45, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [opacity, reduced]);
  return <Animated.View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.wind, opacity }} />;
}

export function TypingDots() {
  const reduced = useReducedMotion();
  const first = useRef(new Animated.Value(reduced ? 0.8 : 0.35)).current;
  const second = useRef(new Animated.Value(reduced ? 0.8 : 0.35)).current;
  const third = useRef(new Animated.Value(reduced ? 0.8 : 0.35)).current;
  useEffect(() => {
    const dots = [first, second, third];
    if (reduced) { dots.forEach((dot) => dot.setValue(0.8)); return; }
    const loops = dots.map((dot, index) => {
      const animation = Animated.loop(Animated.sequence([
        Animated.delay(index * 160),
        Animated.timing(dot, { toValue: 1, duration: 360, easing: premiumEase, useNativeDriver: true }),
        Animated.timing(dot, { toValue: 0.35, duration: 360, easing: premiumEase, useNativeDriver: true }),
      ]));
      animation.start();
      return animation;
    });
    return () => loops.forEach((animation) => animation.stop());
  }, [first, reduced, second, third]);
  return <View accessibilityLabel="Helper is thinking" style={{ flexDirection: "row", gap: 6, marginTop: 12, minHeight: 24, alignItems: "center" }}>
    {[first, second, third].map((dot, index) => <Animated.View key={index} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.fg2, opacity: dot }} />)}
  </View>;
}

/** Selected expiry pill slides. Settled, it is the same white chip. */
export function ExpiryRail({ keys, selected, onSelect, label }: { keys: readonly string[]; selected: string; onSelect: (key: string) => void; label: (key: string) => string }) {
  const reduced = useReducedMotion();
  const x = useRef(new Animated.Value(0)).current;
  const boxes = useRef<Record<string, { x: number; w: number }>>({});
  const [width, setWidth] = useState(0);
  const place = (key: string) => {
    const box = boxes.current[key];
    if (!box) return;
    setWidth(box.w);
    if (reduced) x.setValue(box.x);
    else Animated.timing(x, { toValue: box.x, duration: premiumMotion.screen, easing: premiumEase, useNativeDriver: true }).start();
  };
  useEffect(() => { place(selected); }, [selected, reduced]);
  return <ScrollView horizontal showsHorizontalScrollIndicator={false}>
    <View style={{ height: L.strike, justifyContent: "center" }}>
      {width > 0 ? <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, height: L.strike, width, borderRadius: C.radius.pill, backgroundColor: C.fg, transform: [{ translateX: x }] }} /> : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {keys.map((key) => <View key={key} onLayout={(event) => { const next = { x: event.nativeEvent.layout.x, w: event.nativeEvent.layout.width }; const prev = boxes.current[key]; boxes.current[key] = next; if (!prev || prev.x !== next.x || prev.w !== next.w) place(selected); }}>
          <LinePressable accessibilityRole="radio" accessibilityState={{ selected: key === selected }} onPress={() => onSelect(key)} style={{ minHeight: L.target, minWidth: L.target, justifyContent: "center" }}>
            <View style={{ height: L.strike, borderRadius: C.radius.pill, backgroundColor: key === selected ? "transparent" : C.surface2, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontFamily: F.bodySemi, fontSize: 15, color: key === selected ? C.bg : C.fg }}>{label(key)}</Text>
            </View>
          </LinePressable>
        </View>)}
      </View>
    </View>
  </ScrollView>;
}

/** Check settles in under 800ms. No overshoot. */
export function SuccessCheck({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  const scale = useRef(new Animated.Value(reduced ? 1 : 0.98)).current;
  useEffect(() => {
    if (reduced) { opacity.setValue(1); scale.setValue(1); return; }
    const animation = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 600, easing: premiumEase, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 600, easing: premiumEase, useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [opacity, reduced, scale]);
  return <Animated.View style={{ opacity, transform: [{ scale }] }}>{children}</Animated.View>;
}
