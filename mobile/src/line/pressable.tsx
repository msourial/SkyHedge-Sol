import { useRef, useState } from "react";
import { Animated, Easing, Pressable, type PressableProps } from "react-native";
import { lineMotion } from "../../../shared/ui-tokens.ts";
import { useReducedMotion } from "../liquid-glass.tsx";
const NativePressable = Animated.createAnimatedComponent(Pressable);
export function LinePressable({ style, onPressIn, onPressOut, accessibilityRole = "button", ...props }: PressableProps) {
  const [pressed, setPressed] = useState(false);
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const animate = (value: number) => {
    scale.stopAnimation();
    opacity.stopAnimation();
    if (reduced) {
      scale.setValue(1);
      Animated.timing(opacity, { toValue: value === 1 ? 1 : 0.85, duration: 120, useNativeDriver: true }).start();
      return;
    }
    Animated.timing(opacity, { toValue: value === 1 ? 1 : 0.9, duration: value === 1 ? 150 : 80, useNativeDriver: true }).start();
    if (value === 1) Animated.spring(scale, { toValue: 1, damping: lineMotion.springDamping, stiffness: lineMotion.springStiffness, useNativeDriver: true }).start();
    else Animated.timing(scale, { toValue: lineMotion.pressScale, duration: lineMotion.pressMs, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  };
  return <NativePressable {...props} accessibilityRole={accessibilityRole} style={[typeof style === "function" ? style({ pressed }) : style, { transform: [{ scale }], opacity }]}
    onPressIn={(event) => { setPressed(true); animate(lineMotion.pressScale); onPressIn?.(event); }}
    onPressOut={(event) => { setPressed(false); animate(1); onPressOut?.(event); }} />;
}
