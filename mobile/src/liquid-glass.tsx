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

/**
 * Real crossfade. The outgoing tab stays mounted, pinned to the top, while its opacity falls from 1 to 0
 * and the incoming tab rises from 0 to 1 over 180 ms. Both share one native-driven value, so the opacities
 * always cross at the midpoint and the field is never blank. The outgoing layer keeps its last element
 * tree, so it does no re-render work during the fade.
 */
export function ScreenTransition({ transitionKey, children }: { transitionKey: string; children: React.ReactNode }) {
  const reducedMotion = useReducedMotion();
  const progress = useRef(new Animated.Value(1)).current;
  const latest = useRef<TabLayer>({ key: transitionKey, node: children });
  const [tracked, setTracked] = useState(transitionKey);
  const [outgoing, setOutgoing] = useState<TabLayer | null>(null);
  if (tracked !== transitionKey) {
    setTracked(transitionKey);
    if (!reducedMotion) { progress.setValue(0); setOutgoing(latest.current); } else setOutgoing(null);
  }
  useLayoutEffect(() => { latest.current = { key: transitionKey, node: children }; });
  useLayoutEffect(() => {
    if (!outgoing) return;
    progress.stopAnimation();
    progress.setValue(0);
    const fade = Animated.timing(progress, { toValue: 1, duration: 180, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    fade.start(({ finished }) => { if (finished) setOutgoing(null); });
    return () => fade.stop();
  }, [outgoing, progress]);
  const fadeOut = progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  return <RNView>
    {outgoing && outgoing.key !== transitionKey ? <Animated.View key={outgoing.key} pointerEvents="none" style={[styles.outgoing, { opacity: fadeOut }]}>{outgoing.node}</Animated.View> : null}
    <Animated.View key={transitionKey} style={{ opacity: progress }}>{children}</Animated.View>
  </RNView>;
}

const styles = StyleSheet.create({ outgoing: { position: "absolute", top: 0, left: 0, right: 0 } });
