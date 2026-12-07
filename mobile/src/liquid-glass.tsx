import React, { createContext, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View as RNView, type PressableProps, type StyleProp, type ViewStyle, type View } from "react-native";

export const GlassTargetContext = createContext<React.RefObject<View | null> | null>(null);

/**
 * One shared reduce-motion store. Every pressable, figure and card reads this hook, so a per-instance
 * AccessibilityInfo bridge call plus a listener on every mount (dozens per tab) was pure overhead.
 */
let reducedMotionValue = false;
let reducedMotionStarted = false;
const reducedMotionListeners = new Set<() => void>();
function applyReducedMotion(value: boolean) {
  if (value === reducedMotionValue) return;
  reducedMotionValue = value;
  reducedMotionListeners.forEach((notify) => notify());
}
function startReducedMotion() {
  if (reducedMotionStarted) return;
  reducedMotionStarted = true;
  void AccessibilityInfo.isReduceMotionEnabled().then(applyReducedMotion).catch(() => applyReducedMotion(false));
  AccessibilityInfo.addEventListener("reduceMotionChanged", applyReducedMotion);
}
function subscribeReducedMotion(notify: () => void) {
  reducedMotionListeners.add(notify);
  return () => { reducedMotionListeners.delete(notify); };
}
const readReducedMotion = () => reducedMotionValue;

export function useReducedMotion() {
  startReducedMotion();
  return useSyncExternalStore(subscribeReducedMotion, readReducedMotion, readReducedMotion);
}

export function TactilePressable({ children, containerStyle, onPressIn, onPressOut, ...props }: PressableProps & { containerStyle?: StyleProp<ViewStyle> }) {
  const reducedMotion = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const animateScale = (toValue: number) => {
    if (reducedMotion) return;
    Animated.spring(scale, { toValue, tension: 120, friction: 14, useNativeDriver: true }).start();
  };
  return <Animated.View style={[{ transform: [{ scale }] }, containerStyle]}>
    <Pressable
      {...props}
      onPressIn={(event) => { onPressIn?.(event); animateScale(0.985); }}
      onPressOut={(event) => { onPressOut?.(event); animateScale(1); }}
    >
      {children}
    </Pressable>
  </Animated.View>;
}

type TabLayer = { key: string; node: React.ReactNode };
type TabFade = { current: { key: string; fade: Animated.Value }; outgoing: (TabLayer & { fade: Animated.Value }) | null };

/**
 * Real crossfade. The outgoing tab stays mounted, pinned to the top, while its opacity falls 1 to 0 and the
 * incoming tab rises 0 to 1 over 180 ms. Each layer owns its own native-driven value and the incoming
 * layer is created at opacity 0, so no frame can be blank: the old tab is never touched before the new one
 * is mounted and visible. The outgoing layer keeps its last element tree, so it does no re-render work.
 */
export function ScreenTransition({ transitionKey, children }: { transitionKey: string; children: React.ReactNode }) {
  const reducedMotion = useReducedMotion();
  const latest = useRef<TabLayer>({ key: transitionKey, node: children });
  const [state, setState] = useState<TabFade>(() => ({ current: { key: transitionKey, fade: new Animated.Value(1) }, outgoing: null }));
  if (state.current.key !== transitionKey) {
    setState({
      current: { key: transitionKey, fade: new Animated.Value(reducedMotion ? 1 : 0) },
      outgoing: reducedMotion ? null : { ...latest.current, fade: state.current.fade },
    });
  }
  useLayoutEffect(() => { latest.current = { key: transitionKey, node: children }; });
  const outgoing = state.outgoing;
  const incoming = state.current.fade;
  useLayoutEffect(() => {
    if (!outgoing) return;
    const timing = (value: Animated.Value, toValue: number) => Animated.timing(value, { toValue, duration: 180, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const fade = Animated.parallel([timing(incoming, 1), timing(outgoing.fade, 0)]);
    fade.start(({ finished }) => { if (finished) setState((s) => (s.outgoing === outgoing ? { ...s, outgoing: null } : s)); });
    return () => fade.stop();
  }, [incoming, outgoing]);
  return <RNView>
    {outgoing ? <Animated.View key={outgoing.key} pointerEvents="none" style={[styles.outgoing, { opacity: outgoing.fade }]}>{outgoing.node}</Animated.View> : null}
    <Animated.View key={state.current.key} style={{ opacity: incoming }}>{children}</Animated.View>
  </RNView>;
}

const styles = StyleSheet.create({ outgoing: { position: "absolute", top: 0, left: 0, right: 0 } });
