import { Children, useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Animated, Easing, ScrollView, Text, View } from "react-native";
import { marketsV4Layout as L } from "../../../shared/ui-markets-layout.ts";
import { lineTokens as C } from "../../../shared/ui-tokens.ts";
import { useReducedMotion } from "../liquid-glass.tsx";
import { LinePressable } from "../line/pressable.tsx";
import { F } from "../theme.ts";

/** Expressive but classy: a short spring with a small overshoot. */
export const boldSpring = { damping: 14, stiffness: 140, mass: 0.8, useNativeDriver: true as const };
export const boldMotion = { rise: 40, stagger: 90 } as const;
const fadeOnly = { duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true as const };

export function FadeRise({ children, index = 0, changeKey, axis = "y" }: { children: ReactNode; index?: number; changeKey?: string | number; axis?: "x" | "y" }) {
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(0)).current;
  const shift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    opacity.setValue(0);
    if (reduced) {
      shift.setValue(0);
      const fade = Animated.timing(opacity, { toValue: 1, ...fadeOnly });
      fade.start();
      return () => fade.stop();
    }
    shift.setValue(boldMotion.rise);
    const delay = Math.min(index, 8) * boldMotion.stagger;
    const animation = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 320, delay, useNativeDriver: true }),
      Animated.spring(shift, { toValue: 0, delay, ...boldSpring }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [axis, changeKey, index, opacity, reduced, shift]);
  const transform = axis === "x" ? [{ translateX: shift }] : [{ translateY: shift }];
  return <Animated.View style={{ opacity, transform }}>{children}</Animated.View>;
}

const NUMBER = /-?\d[\d,]*(?:\.\d+)?/;
function parseNum(text: string): number | null {
  const match = text.match(NUMBER);
  if (!match) return null;
  const value = Number(match[0].replace(/,/g, ""));
  return Number.isFinite(value) ? value : null;
}
function paint(text: string, value: number): string {
  const sample = text.match(NUMBER)?.[0] ?? "";
  const decimals = sample.includes(".") ? (sample.split(".")[1] ?? "").length : 0;
  const formatted = decimals ? value.toFixed(decimals) : String(Math.round(value));
  return text.replace(NUMBER, formatted);
}

/** Tweens the first number in a label. Text cannot ride the native driver, so the count runs on the JS thread. */
export function CountText({ text, style, fromZero = false }: { text: string; style?: object; fromZero?: boolean }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(() => parseNum(text) == null ? text : paint(text, 0));
  const previous = useRef<number | null>(0);
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const next = parseNum(text);
    const start = previous.current;
    if (next == null || start == null || start === next) { previous.current = next; setShown(text); return; }
    previous.current = next;
    if (reduced) {
      setShown(text);
      opacity.setValue(0);
      Animated.timing(opacity, { toValue: 1, ...fadeOnly }).start();
      return;
    }
    const driver = new Animated.Value(0);
    const sub = driver.addListener(({ value }) => setShown(paint(text, start + (next - start) * value)));
    const run = Animated.timing(driver, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    run.start(({ finished }) => { driver.removeListener(sub); if (finished) setShown(text); });
    return () => { driver.removeAllListeners(); run.stop(); };
  }, [opacity, reduced, text]);
  return <Animated.Text style={[style, { opacity }]}>{shown}</Animated.Text>;
}

export function FigureSwap({ value, style, children }: { value: string; style?: object; children: ReactNode }) {
  const child = Children.only(children) as ReactElement<{ style?: object; children?: ReactNode }>;
  const label = typeof child.props.children === "string" || typeof child.props.children === "number" ? String(child.props.children) : value;
  return <View style={style}><CountText text={label} style={child.props.style} /></View>;
}

/** Green live dot with an expanding ring. Closed chips do not use this. */
export function LiveDot() {
  const reduced = useReducedMotion();
  const ring = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) { ring.setValue(0); return; }
    const animation = Animated.loop(Animated.timing(ring, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    animation.start();
    return () => animation.stop();
  }, [reduced, ring]);
  return <View style={{ width: 14, height: 14, alignItems: "center", justifyContent: "center" }}>
    {reduced ? null : <Animated.View pointerEvents="none" style={{ position: "absolute", width: 6, height: 6, borderRadius: 3, borderWidth: 1.5, borderColor: C.wind, opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.85, 0] }), transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 3.6] }) }] }} />}
    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.wind }} />
  </View>;
}

export function ShimmerRows() {
  const reduced = useReducedMotion();
  const sweep = useRef(new Animated.Value(-1)).current;
  useEffect(() => {
    if (reduced) return;
    const animation = Animated.loop(Animated.timing(sweep, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }));
    animation.start();
    return () => animation.stop();
  }, [reduced, sweep]);
  return <View accessibilityLabel="Loading markets">{[0, 1, 2].map((row) => <View key={row} style={{ height: 56, borderRadius: 16, backgroundColor: C.surface1, overflow: "hidden", marginTop: 10 }}>
    {reduced ? null : <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, width: 120, backgroundColor: "rgba(242,245,248,0.08)", transform: [{ translateX: sweep.interpolate({ inputRange: [-1, 1], outputRange: [-140, 320] }) }] }} />}
  </View>)}</View>;
}

export function TypingDots() {
  const reduced = useReducedMotion();
  const first = useRef(new Animated.Value(0.8)).current;
  const second = useRef(new Animated.Value(0.8)).current;
  const third = useRef(new Animated.Value(0.8)).current;
  useEffect(() => {
    const dots = [first, second, third];
    if (reduced) { dots.forEach((dot) => dot.setValue(0.8)); return; }
    const loops = dots.map((dot, index) => {
      const animation = Animated.loop(Animated.sequence([
        Animated.delay(index * 140),
        Animated.timing(dot, { toValue: 1, duration: 280, useNativeDriver: true }),
        Animated.timing(dot, { toValue: 0.35, duration: 280, useNativeDriver: true }),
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

/** Selected expiry pill slides on a spring. Settled, it is the same white chip. */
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
    else Animated.spring(x, { toValue: box.x, ...boldSpring }).start();
  };
  useEffect(() => { place(selected); }, [selected, reduced]);
  return <ScrollView horizontal showsHorizontalScrollIndicator={false}>
    <View style={{ height: L.strike, justifyContent: "center" }}>
      {width > 0 ? <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, height: L.strike, width, borderRadius: C.radius.pill, backgroundColor: C.fg, opacity: reduced ? 1 : undefined, transform: [{ translateX: x }] }} /> : null}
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

/** Check pops past full size, a ring expands, and the payout counts up. */
export function SuccessCheck({ children, payout }: { children: ReactNode; payout?: string }) {
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  const ring = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) {
      scale.setValue(1);
      ring.setValue(1);
      const fade = Animated.timing(opacity, { toValue: 1, ...fadeOnly });
      fade.start();
      return () => fade.stop();
    }
    opacity.setValue(0);
    scale.setValue(0);
    ring.setValue(0);
    const animation = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }),
      Animated.sequence([
        Animated.spring(scale, { toValue: 1.15, damping: 8, stiffness: 220, mass: 0.5, useNativeDriver: true }),
        Animated.spring(scale, { toValue: 1, damping: 14, stiffness: 220, mass: 0.6, useNativeDriver: true }),
      ]),
      Animated.timing(ring, { toValue: 1, duration: 560, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [opacity, reduced, ring, scale]);
  return <View>
    <View style={{ width: 72, height: 72, alignItems: "center", justifyContent: "center" }}>
      {reduced ? null : <Animated.View pointerEvents="none" style={{ position: "absolute", width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: C.glacier, opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.75, 0] }), transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.3, 2.6] }) }] }} />}
      <Animated.View style={{ opacity, transform: [{ scale }] }}>{children}</Animated.View>
    </View>
    {payout ? <CountText text={payout} fromZero style={{ color: C.fg, fontFamily: "Inter_650", fontSize: 22, lineHeight: 28 }} /> : null}
  </View>;
}
