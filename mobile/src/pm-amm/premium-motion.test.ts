import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const motion = readFileSync(new URL("./premium-motion.tsx", import.meta.url), "utf8");
const press = readFileSync(new URL("../line/pressable.tsx", import.meta.url), "utf8");
const sheet = readFileSync(new URL("../line/SignSheet.tsx", import.meta.url), "utf8");
const screen = readFileSync(new URL("../liquid-glass.tsx", import.meta.url), "utf8");

test("bold motion springs on the native driver and fades when motion is reduced", () => {
  assert.match(motion, /Animated\.spring/);
  assert.match(motion, /useNativeDriver: true/);
  assert.match(motion, /useReducedMotion/);
  assert.match(motion, /stagger: 90/);
  assert.match(motion, /rise: 40/);
  assert.match(motion, /damping: 14/);
  assert.match(motion, /toValue: 1\.15/);
  assert.match(screen, /AccessibilityInfo\.isReduceMotionEnabled/);
  assert.doesNotMatch(motion, /haptic|lottie|reanimated|confetti/i);
});

test("press feedback uses the shared 0.96 scale and a native spring", () => {
  assert.match(press, /lineMotion\.pressScale/);
  assert.match(press, /Animated\.spring/);
  assert.match(press, /lineMotion\.springDamping/);
  assert.match(press, /lineMotion\.springStiffness/);
  assert.match(press, /useNativeDriver: true/);
  assert.doesNotMatch(press, /Math\.max\(value, 0\.98\)/);
});

test("review sheet springs in and the confirm state pops", () => {
  assert.match(sheet, /Animated\.spring/);
  assert.match(sheet, /outputRange: \[28, 0\]/);
  assert.match(sheet, /SuccessCheck/);
  assert.match(screen, /translateX\.setValue\(direction \* 56\)/);
  assert.match(screen, /Animated\.spring\(translateX/);
  assert.match(press, /0\.94/);
});
