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

test("animated props never carry a string transform (Reanimated 4 remote-function crash on UI runtime)", () => {
  // `transform: \`translate(...)\`` on an animated SVG node is parsed by Reanimated's CSS processor and
  // calls a non-worklet callback on the UI thread, which kills the app on the Snow and Heat taps.
  const animatedBlocks = [...tiles.matchAll(/use(?:AnimatedProps|AnimatedStyle)\(\(\) => \(\{[^]*?\}\)\);/g)].map((m) => m[0]);
  assert.ok(animatedBlocks.length >= 6);
  for (const block of animatedBlocks) assert.doesNotMatch(block, /transform:\s*`/, block);
  assert.doesNotMatch(tiles, /createAnimatedComponent\(G\)/);
  assert.match(tiles, /transform: \[\{ translateX: sway\.value \}, \{ rotate: `\$\{turn\.value\}deg` \}\]/);
  assert.match(tiles, /transform: \[\{ scale: scale\.value \}\]/);
  // JS callbacks that run on the UI runtime must be worklets.
  assert.match(tiles, /\(finished\) => \{\s*"worklet";/);
  assert.match(tiles, /function useAfterMount/);
});

test("tab change is a 180ms overlapping crossfade with no blank frame", () => {
  assert.match(screen, /duration: 180/);
  assert.match(screen, /position: "absolute", top: 0, left: 0, right: 0/);
  assert.match(screen, /new Animated\.Value\(reducedMotion \? 1 : 0\)/);
  assert.match(screen, /timing\(incoming, 1\), timing\(outgoing\.fade, 0\)/);
  assert.match(screen, /outgoing: reducedMotion \? null : \{ \.\.\.latest\.current, fade: state\.current\.fade \}/);
  assert.doesNotMatch(screen, /\.setValue\(/);
  assert.doesNotMatch(screen, /translateX/);
});

test("reduce-motion is one shared subscription and settled cards skip Reanimated mappers", () => {
  assert.match(screen, /useSyncExternalStore/);
  assert.equal((screen.match(/addEventListener\("reduceMotionChanged"/g) ?? []).length, 1);
  assert.match(motion, /skip \? <View>\{children\}<\/View> : <AnimatedRise/);
});
