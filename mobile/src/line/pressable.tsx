import { useRef, useState } from "react";
import { Animated, Pressable, type PressableProps } from "react-native";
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
    const pressedScale = Math.min(lineMotion.pressScale, 0.94);
    Animated.timing(opacity, { toValue: value === 1 ? 1 : 0.9, duration: 120, useNativeDriver: true }).start();
    Animated.spring(scale, { toValue: value === 1 ? 1 : pressedScale, damping: value === 1 ? 14 : lineMotion.springDamping, stiffness: lineMotion.springStiffness, useNativeDriver: true }).start();
  };
  return <NativePressable {...props} accessibilityRole={accessibilityRole} style={[typeof style === "function" ? style({ pressed }) : style, { transform: [{ scale }], opacity }]}
    onPressIn={(event) => { setPressed(true); animate(lineMotion.pressScale); onPressIn?.(event); }}
    onPressOut={(event) => { setPressed(false); animate(1); onPressOut?.(event); }} />;
}
