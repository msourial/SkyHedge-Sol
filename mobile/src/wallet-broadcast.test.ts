import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BUY_DID_NOT_LAND, BuyDidNotLandError, broadcastUntilConfirmed, isPreflightRejection, isSignOnlyUnsupported, resolveBroadcast, type BroadcastEndpoint } from "./wallet-broadcast.ts";
import { TransactionFailedError } from "./buy-phase.ts";

const raw = new Uint8Array([1, 2, 3]);
function endpoint(over: Partial<BroadcastEndpoint> = {}): BroadcastEndpoint {
  return {
    url: "https://example.devnet",
    sendRawTransaction: async () => "SIG",
    getSignatureStatuses: async () => ({ value: [null] }),
    getBlockHeight: async () => 10,
    ...over,
  };
}
const fast = { sleep: async () => {}, raw, lastValidBlockHeight: 100 };

describe("broadcastUntilConfirmed", () => {
  it("sends with preflight once, rebroadcasts without it, and confirms", async () => {
    const calls: boolean[] = [];
    let polls = 0;
    const e = endpoint({
      sendRawTransaction: async (_raw, o) => { calls.push(o.skipPreflight); return "SIG"; },
      getSignatureStatuses: async () => ({ value: [++polls >= 3 ? { err: null, confirmationStatus: "confirmed" } : null] }),
    });
    const seen: string[] = [];
    const out = await broadcastUntilConfirmed({ ...fast, endpoints: [e], onSignature: (s) => seen.push(s) });
    assert.deepEqual(out, { status: "confirmed", signature: "SIG" });
    assert.deepEqual(seen, ["SIG"]);
    assert.equal(calls[0], false);
    assert.ok(calls.slice(1).every((skip) => skip === true));
    assert.ok(calls.length >= 3);
  });
  it("fails over when the first endpoint is rate limited", async () => {
    const limited = endpoint({ sendRawTransaction: async () => { throw new Error("429 Too Many Requests"); }, getSignatureStatuses: async () => { throw new Error("429"); }, getBlockHeight: async () => { throw new Error("429"); } });
    const ok = endpoint({ getSignatureStatuses: async () => ({ value: [{ err: null, confirmationStatus: "finalized" }] }) });
    assert.equal((await broadcastUntilConfirmed({ ...fast, endpoints: [limited, ok] })).status, "confirmed");
  });
  it("reports a preflight rejection without a signature", async () => {
    const e = endpoint({ sendRawTransaction: async () => { throw new Error("Transaction simulation failed: Error processing Instruction 2: custom program error: 0x1"); } });
    assert.equal((await broadcastUntilConfirmed({ ...fast, endpoints: [e] })).status, "rejected");
  });
  it("rejects only when every endpoint refuses the buy", async () => {
    const refuse = endpoint({ sendRawTransaction: async () => { throw new Error("Transaction simulation failed: custom program error: 0x1772"); } });
    const stale = endpoint({ sendRawTransaction: async () => { throw new Error("Transaction simulation failed: custom program error: 0x1"); } });
    assert.equal((await broadcastUntilConfirmed({ ...fast, endpoints: [refuse, stale] })).status, "rejected");
    const ok = endpoint({ getSignatureStatuses: async () => ({ value: [{ err: null, confirmationStatus: "confirmed" }] }) });
    assert.equal((await broadcastUntilConfirmed({ ...fast, endpoints: [stale, ok] })).status, "confirmed");
  });
  it("keeps retrying a lagging endpoint that has not seen the blockhash yet", async () => {
    let n = 0;
    const e = endpoint({
      sendRawTransaction: async () => { if (++n < 3) throw new Error("Transaction simulation failed: Blockhash not found"); return "SIG"; },
      getSignatureStatuses: async () => ({ value: [{ err: null, confirmationStatus: "confirmed" }] }),
    });
    assert.equal((await broadcastUntilConfirmed({ ...fast, endpoints: [e] })).status, "confirmed");
  });
  it("returns a failed outcome for an on-chain error", async () => {
    const e = endpoint({ getSignatureStatuses: async () => ({ value: [{ err: { InstructionError: [2, { Custom: 6006 }] }, confirmationStatus: "confirmed" }] }) });
    assert.equal((await broadcastUntilConfirmed({ ...fast, endpoints: [e] })).status, "failed");
  });
  it("ends as expired once the last valid block height passes with no status", async () => {
    let height = 99;
    const e = endpoint({ getBlockHeight: async () => ++height });
    assert.deepEqual(await broadcastUntilConfirmed({ ...fast, endpoints: [e] }), { status: "expired", signature: "SIG" });
  });
  it("confirms on the final look even when the height has passed", async () => {
    let looks = 0;
    const e = endpoint({ getBlockHeight: async () => 101, getSignatureStatuses: async () => ({ value: [++looks >= 2 ? { err: null, confirmationStatus: "confirmed" } : null] }) });
    assert.equal((await broadcastUntilConfirmed({ ...fast, endpoints: [e] })).status, "confirmed");
  });
  it("gives up as unsent when no endpoint ever accepts the transaction", async () => {
    let t = 0;
    const e = endpoint({ sendRawTransaction: async () => { throw new Error("fetch failed"); } });
    const out = await broadcastUntilConfirmed({ ...fast, endpoints: [e], maxMs: 10, now: () => (t += 5) });
    assert.deepEqual(out, { status: "timeout", signature: undefined });
  });
});

describe("resolveBroadcast", () => {
  it("returns the signature only when confirmed", () => {
    assert.equal(resolveBroadcast({ status: "confirmed", signature: "SIG" }), "SIG");
  });
  it("keeps the signature on a timeout so the pending block can reconcile", () => {
    assert.throws(() => resolveBroadcast({ status: "timeout", signature: "SIG" }), (e: unknown) => e instanceof TransactionFailedError && e.signature === "SIG");
  });
  it("ends an expired, refused or never-sent buy as a clear failure with no signature", () => {
    for (const outcome of [{ status: "expired" as const, signature: "SIG" }, { status: "timeout" as const }, { status: "rejected" as const, message: "x" }]) {
      assert.throws(() => resolveBroadcast(outcome), (e: unknown) => e instanceof BuyDidNotLandError && !("signature" in e));
    }
    assert.throws(() => resolveBroadcast({ status: "expired", signature: "SIG" }), (e: unknown) => e instanceof Error && e.message === BUY_DID_NOT_LAND);
  });
  it("marks an on-chain failure as confirmed", () => {
    assert.throws(() => resolveBroadcast({ status: "failed", signature: "SIG", err: { InstructionError: [0, { Custom: 6006 }] } }), (e: unknown) => e instanceof TransactionFailedError && e.confirmedFailure);
  });
});

describe("fallback detection", () => {
  it("falls back only when sign_transactions is unsupported", () => {
    assert.equal(isSignOnlyUnsupported(Object.assign(new Error("Method not found"), { code: -32601 })), true);
    assert.equal(isSignOnlyUnsupported(new Error("sign_transactions is not supported by this wallet")), true);
  });
  it("never re-prompts after a decline or an unrelated error", () => {
    assert.equal(isSignOnlyUnsupported(new Error("User declined the request")), false);
    assert.equal(isSignOnlyUnsupported(new Error("ERROR_NOT_SIGNED: not signed")), false);
    assert.equal(isSignOnlyUnsupported(new Error("Timed out waiting for response with id=2")), false);
  });
  it("tells a blockhash lag from a real preflight rejection", () => {
    assert.equal(isPreflightRejection(new Error("Transaction simulation failed: Blockhash not found")), false);
    assert.equal(isPreflightRejection(new Error("Transaction simulation failed: custom program error: 0x1772")), true);
    assert.equal(isPreflightRejection(new Error("429 Too Many Requests")), false);
  });
});
