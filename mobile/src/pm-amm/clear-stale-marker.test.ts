import assert from "node:assert/strict";
import { test } from "node:test";
import { PublicKey } from "@solana/web3.js";
import { clearIfNothingLanded, readHeadSignature } from "./transactions.ts";

const owner = new PublicKey("DKA9RkGvaW4isyj5xdiZ2oGVUkD1UL64Ha1BazXZFD6y");
const store = () => { let removed = false; return { removed: () => removed, get: async () => null, set: async () => {}, remove: async () => { removed = true; } }; };
const conn = (impl: () => Promise<any>) => ({ getSignaturesForAddress: impl }) as any;

test("clears the block when nothing from the wallet landed since the attempt", async () => {
  const s = store();
  const createdAt = Date.now();
  assert.equal(await clearIfNothingLanded({ connection: conn(async () => [{ blockTime: Math.floor(createdAt / 1000) - 3600 }]), owner, store: s, createdAt, settleMs: 0 }), true);
  assert.equal(s.removed(), true);
});
test("keeps the block when the wallet has a newer transaction or the chain cannot be read", async () => {
  const createdAt = Date.now();
  const a = store();
  assert.equal(await clearIfNothingLanded({ connection: conn(async () => [{ blockTime: Math.floor(createdAt / 1000) + 2 }]), owner, store: a, createdAt, settleMs: 0 }), false);
  assert.equal(a.removed(), false);
  const b = store();
  assert.equal(await clearIfNothingLanded({ connection: conn(async () => { throw new Error("429"); }), owner, store: b, createdAt, settleMs: 0 }), false);
  assert.equal(b.removed(), false);
});

test("a transaction that landed before the attempt does not block the retry", async () => {
  const s = store();
  const conn2 = conn(async () => [{ signature: "head", blockTime: Math.floor(Date.now() / 1000) }, { signature: "older" }]);
  assert.equal(await clearIfNothingLanded({ connection: conn2, owner, store: s, createdAt: Date.now(), head: "head", settleMs: 0 }), true);
  assert.equal(s.removed(), true);
});
test("a signature above the old head, or an old head out of view, keeps the block", async () => {
  const a = store();
  assert.equal(await clearIfNothingLanded({ connection: conn(async () => [{ signature: "new" }, { signature: "head" }]), owner, store: a, createdAt: 0, head: "head", settleMs: 0 }), false);
  const b = store();
  assert.equal(await clearIfNothingLanded({ connection: conn(async () => [{ signature: "x" }]), owner, store: b, createdAt: 0, head: "head", settleMs: 0 }), false);
  assert.equal(a.removed() || b.removed(), false);
  const c = store();
  assert.equal(await clearIfNothingLanded({ connection: conn(async () => []), owner, store: c, createdAt: 0, head: null, settleMs: 0 }), true);
});
test("reads the newest signature before an attempt, and reports an unreadable chain as unknown", async () => {
  assert.equal(await readHeadSignature(conn(async () => [{ signature: "h" }]), owner), "h");
  assert.equal(await readHeadSignature(conn(async () => []), owner), null);
  assert.equal(await readHeadSignature(conn(async () => { throw new Error("429"); }), owner), undefined);
});
