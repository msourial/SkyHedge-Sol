import React, { createContext, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, type PressableProps, type StyleProp, type ViewStyle, type View } from "react-native";

export const GlassTargetContext = createContext<React.RefObject<View | null> | null>(null);

let cachedReduced: boolean | null = null;

export function useReducedMotion() {
  const [reducedMotion, setReducedMotion] = useState(cachedReduced ?? true);
  useEffect(() => {
    let live = true;
    const apply = (value: boolean) => { cachedReduced = value; if (live) setReducedMotion(value); };
    if (cachedReduced != null) setReducedMotion(cachedReduced);
    void AccessibilityInfo.isReduceMotionEnabled().then(apply).catch(() => apply(true));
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

export function ScreenTransition({ transitionKey, children }: { transitionKey: string; children: React.ReactNode }) {
  const reducedMotion = useReducedMotion();
  const opacity = useRef(new Animated.Value(1)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    opacity.stopAnimation();
    translateY.stopAnimation();
    opacity.setValue(0);
    if (reducedMotion) {
      translateY.setValue(0);
      Animated.timing(opacity, { toValue: 1, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      return;
    }
    translateY.setValue(24);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 280, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, damping: 12, stiffness: 170, mass: 0.7, useNativeDriver: true }),
    ]).start();
  }, [opacity, reducedMotion, transitionKey, translateY]);
  return <Animated.View style={{ opacity, transform: [{ translateY }] }}>{children}</Animated.View>;
}

