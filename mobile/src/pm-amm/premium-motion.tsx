import { Children, useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Animated, Easing, ScrollView, Text, View } from "react-native";
import Reanimated, { useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from "react-native-reanimated";
import { marketsV4Layout as L } from "../../../shared/ui-markets-layout.ts";
import { lineTokens as C } from "../../../shared/ui-tokens.ts";
import { useReducedMotion } from "../liquid-glass.tsx";
import { LinePressable } from "../line/pressable.tsx";
import { F } from "../theme.ts";

/** Calm card entrance. Plays on the first mount only. */
const ENTER = { stiffness: 260, damping: 30, mass: 1, overshootClamping: true };
let entrancesPlayed = false;

/** Only the first screen of cards animates. Later mounts render a plain View with no Reanimated mappers. */
export function FadeRise({ children, index = 0 }: { children: ReactNode; index?: number; changeKey?: string | number; axis?: "x" | "y" }) {
  const reduced = useReducedMotion();
  const skip = useRef(entrancesPlayed || reduced).current;
  useEffect(() => { entrancesPlayed = true; }, []);
  return skip ? <View>{children}</View> : <AnimatedRise index={index}>{children}</AnimatedRise>;
}

function AnimatedRise({ children, index }: { children: ReactNode; index: number }) {
  const opacity = useSharedValue(0);
  const y = useSharedValue(8);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ translateY: y.value }] }));
  useEffect(() => {
    const delay = index * 40;
    opacity.value = withDelay(delay, withTiming(1, { duration: 280 }));
    y.value = withDelay(delay, withSpring(0, ENTER));
  }, [index, opacity, y]);
  return <Reanimated.View style={style}>{children}</Reanimated.View>;
}

/** Hero numeral and chance: a 4dp crossfade. No rolling digits. */
export function FigureSwap({ value, style, children }: { value: string; style?: object; children: ReactNode }) {
  const reduced = useReducedMotion();
  const child = Children.only(children) as ReactElement<{ style?: object; children?: ReactNode }>;
  const label = typeof child.props.children === "string" || typeof child.props.children === "number" ? String(child.props.children) : value;
  const [shown, setShown] = useState(label);
  const opacity = useSharedValue(1);
  const y = useSharedValue(0);
  const anim = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ translateY: y.value }] }));
  useEffect(() => {
    if (label === shown) return;
    if (reduced) { setShown(label); opacity.value = 1; y.value = 0; return; }
    opacity.value = withTiming(0, { duration: 100 });
    y.value = withTiming(-4, { duration: 200 });
    const timer = setTimeout(() => {
      setShown(label);
      y.value = 4;
      opacity.value = 0;
      opacity.value = withTiming(1, { duration: 200 });
      y.value = withTiming(0, { duration: 200 });
    }, 100);
    return () => clearTimeout(timer);
  }, [label, opacity, reduced, shown, y]);
  return <Reanimated.View style={[style, anim]}><Text style={child.props.style}>{shown}</Text></Reanimated.View>;
}

/** Static live dot. No pulse. */
export function LiveDot() {
  return <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.wind }} />;
}

export function TypingDots() {
  return <View accessibilityLabel="Helper is thinking" style={{ flexDirection: "row", gap: 6, marginTop: 12, minHeight: 24, alignItems: "center" }}>
    {[0, 1, 2].map((dot) => <View key={dot} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.fg2, opacity: 0.8 }} />)}
  </View>;
}

/** Selected expiry pill eases across. No overshoot. */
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
    else Animated.timing(x, { toValue: box.x, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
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

/** Quiet confirm mark. No ring and no count. */
export function SuccessCheck({ children }: { children: ReactNode; payout?: string }) {
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) { opacity.setValue(1); return; }
    const fade = Animated.timing(opacity, { toValue: 1, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    fade.start();
    return () => fade.stop();
  }, [opacity, reduced]);
  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}
