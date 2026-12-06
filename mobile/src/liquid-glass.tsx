import React, { createContext, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, type PressableProps, type StyleProp, type ViewStyle, type View } from "react-native";

export const GlassTargetContext = createContext<React.RefObject<View | null> | null>(null);

let cachedReduced: boolean | null = null;

export function useReducedMotion() {
  const [reducedMotion, setReducedMotion] = useState(cachedReduced ?? false);
  useEffect(() => {
    let live = true;
    const apply = (value: boolean) => { cachedReduced = value; if (live) setReducedMotion(value); };
    if (cachedReduced != null) setReducedMotion(cachedReduced);
    void AccessibilityInfo.isReduceMotionEnabled().then(apply).catch(() => { if (live) setReducedMotion(false); });
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", apply);
    return () => { live = false; subscription.remove(); };
  }, []);
  return reducedMotion;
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

const TAB_ORDER = ["catalog", "protect", "wallet"] as const;
export function ScreenTransition({ transitionKey, children, order = TAB_ORDER }: { transitionKey: string; children: React.ReactNode; order?: readonly string[] }) {
  const reducedMotion = useReducedMotion();
  const opacity = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const previous = useRef(transitionKey);
  useEffect(() => {
    const from = order.indexOf(previous.current);
    const to = order.indexOf(transitionKey);
    const direction = from < 0 || to < 0 || to === from ? 1 : to > from ? 1 : -1;
    previous.current = transitionKey;
    opacity.stopAnimation();
    translateX.stopAnimation();
    opacity.setValue(0);
    if (reducedMotion) {
      translateX.setValue(0);
      Animated.timing(opacity, { toValue: 1, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      return;
    }
    translateX.setValue(direction * 56);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 320, useNativeDriver: true }),
      Animated.spring(translateX, { toValue: 0, damping: 14, stiffness: 140, mass: 0.8, useNativeDriver: true }),
    ]).start();
  }, [opacity, order, reducedMotion, transitionKey, translateX]);
  return <Animated.View style={{ opacity, transform: [{ translateX }] }}>{children}</Animated.View>;
}

