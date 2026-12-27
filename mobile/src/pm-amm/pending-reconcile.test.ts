import test from "node:test";
import assert from "node:assert/strict";
import { reconcilePendingSend, NO_SIGNATURE_EXPIRY_MS } from "./transactions.ts";

const owner = "11111111111111111111111111111111";
function store(marker: any) { let m = marker; return { get: async () => m, set: async (_o: string, v: any) => { m = v; }, remove: async () => { m = null; }, peek: () => m }; }
function conn(sigs: { blockTime: number | null }[]) { return { rpcEndpoint: "https://api.devnet.solana.com", getSignaturesForAddress: async () => sigs } as any; }

test("a fresh no-signature marker stays paused", async () => {
  const s = store({ market: "m", kind: "buy", createdAt: Date.now() });
  const r = await reconcilePendingSend({ connection: conn([]), owner, store: s as any });
  assert.equal(r.status, "pending"); assert.ok(s.peek());
});
test("an expired no-signature marker with no later wallet activity clears", async () => {
  const s = store({ market: "m", kind: "buy", createdAt: Date.now() - NO_SIGNATURE_EXPIRY_MS - 1000 });
  const r = await reconcilePendingSend({ connection: conn([{ blockTime: Math.floor((Date.now() - 3_600_000) / 1000) }]), owner, store: s as any });
  assert.equal(r.status, "expired"); assert.equal(s.peek(), null);
});
test("an expired no-signature marker with later wallet activity stays paused", async () => {
  const createdAt = Date.now() - NO_SIGNATURE_EXPIRY_MS - 1000;
  const s = store({ market: "m", kind: "buy", createdAt });
  const r = await reconcilePendingSend({ connection: conn([{ blockTime: Math.floor(createdAt / 1000) + 5 }]), owner, store: s as any });
  assert.equal(r.status, "unknown"); assert.ok(s.peek());
});
