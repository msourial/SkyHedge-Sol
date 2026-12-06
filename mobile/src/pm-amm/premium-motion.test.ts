import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const motion = readFileSync(new URL("./premium-motion.tsx", import.meta.url), "utf8");
const press = readFileSync(new URL("../line/pressable.tsx", import.meta.url), "utf8");
const sheet = readFileSync(new URL("../line/SignSheet.tsx", import.meta.url), "utf8");
const screen = readFileSync(new URL("../liquid-glass.tsx", import.meta.url), "utf8");

test("premium motion uses the gentle curve, native driver, and reduce-motion", () => {
  assert.match(motion, /Easing\.bezier\(0\.4, 0, 0\.2, 1\)/);
  assert.match(motion, /useNativeDriver: true/);
  assert.match(motion, /useReducedMotion/);
  assert.match(screen, /AccessibilityInfo\.isReduceMotionEnabled/);
  assert.match(motion, /stagger: 40/);
  assert.match(motion, /rise: 8/);
  assert.doesNotMatch(motion, /haptic|lottie|reanimated|confetti/i);
});

test("press feedback stays on the native driver without overshoot", () => {
  assert.match(press, /lineMotion\.pressScale/);
  assert.match(press, /Animated\.spring/);
  assert.match(press, /overshootClamping: true/);
  assert.match(press, /useNativeDriver: true/);
});

test("review sheet and screen transitions fade and rise a short distance", () => {
  assert.match(sheet, /outputRange: \[16, 0\]/);
  assert.match(sheet, /SuccessCheck/);
  assert.match(screen, /translateY\.setValue\(8\)/);
  assert.match(screen, /duration: 400/);
  assert.match(screen, /Easing\.bezier\(0\.4, 0, 0\.2, 1\)/);
});
