import { test } from "node:test";
import assert from "node:assert/strict";
import { windowHasEnded } from "./open-window.ts";

const now = Math.floor(Date.parse("2026-12-05T04:00:00Z") / 1000);

test("a stale October window is hidden and December windows stay", () => {
  assert.equal(windowHasEnded({ end: "2026-10-02", endTs: 1794333510 }, now), true);
  assert.equal(windowHasEnded({ end: "2026-12-09", endTs: 1796601600 }, now), false);
  assert.equal(windowHasEnded({ end: "2026-12-16", endTs: 1797224399 }, now), false);
});

test("a window that has reached its chain close time is hidden the same day", () => {
  assert.equal(windowHasEnded({ end: "2026-12-05", endTs: now }, now), true);
});
