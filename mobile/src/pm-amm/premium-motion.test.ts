import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const motion = readFileSync(new URL("./premium-motion.tsx", import.meta.url), "utf8");
const tiles = readFileSync(new URL("./tile-motion.tsx", import.meta.url), "utf8");
const press = readFileSync(new URL("../line/pressable.tsx", import.meta.url), "utf8");
const screen = readFileSync(new URL("../liquid-glass.tsx", import.meta.url), "utf8");
const avatar = readFileSync(new URL("../line/PerilAvatar.tsx", import.meta.url), "utf8");

test("card entrances rise 8dp on a clamped spring and tabs only crossfade", () => {
  assert.match(motion, /stiffness: 260, damping: 30, mass: 1, overshootClamping: true/);
  assert.match(motion, /index \* 40/);
  assert.match(motion, /withSpring/);
  assert.match(motion, /translateY: y.value/);
  assert.match(screen, /duration: 180/);
  assert.doesNotMatch(screen, /translateX/);
  assert.match(screen, /AccessibilityInfo\.isReduceMotionEnabled/);
  assert.doesNotMatch(motion, /haptic|lottie|confetti/i);
});

test("press uses the shared 0.96 scale over the shared press duration", () => {
  assert.match(press, /lineMotion\.pressScale/);
  assert.match(press, /lineMotion\.pressMs/);
  assert.match(press, /Animated\.spring/);
  assert.match(press, /lineMotion\.springDamping/);
  assert.match(press, /lineMotion\.springStiffness/);
  assert.match(press, /overshootClamping: true/);
  assert.match(press, /useNativeDriver: true/);
  assert.doesNotMatch(press, /0\.94/);
});

test("selected tiles play one-shot svg motion and rest on Phosphor glyphs", () => {
  assert.match(avatar, /CloudRain/);
  assert.match(avatar, /Snowflake/);
  assert.match(avatar, /ThermometerSimple/);
  assert.match(avatar, /weight="bold"/);
  assert.match(tiles, /duration: 360/);
  assert.match(tiles, /index \* 80|delay={index \* 80}/);
  assert.match(tiles, /duration: 700/);
  assert.match(tiles, /strokeDashoffset/);
  assert.match(tiles, /duration: 500/);
  assert.match(tiles, /delay={index \* 60}/);
  assert.match(tiles, /duration: 320/);
  assert.match(tiles, /useAnimatedProps/);
  assert.match(tiles, /duration: 150/);
  assert.doesNotMatch(tiles, /overflow:\s*"hidden"/);
});
