import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { waitForSignature } from "./wallet-confirm.ts";

const fast = { sleep: async () => {}, intervalMs: 1 };
const reader = (script: any[]) => { let i = 0; return { calls: () => i, getSignatureStatuses: async () => { const s = script[Math.min(i++, script.length - 1)]; if (s instanceof Error) throw s; return { value: [s] }; } }; };

describe("waitForSignature", () => {
  it("returns confirmed once the chain reports confirmed or finalized", async () => {
    const r = reader([null, { err: null, confirmationStatus: "processed" }, { err: null, confirmationStatus: "confirmed" }]);
    assert.deepEqual(await waitForSignature(r, "sig", fast), { status: "confirmed" });
    assert.equal(r.calls(), 3);
  });
  it("reports an on-chain failure with its error", async () => {
    const r = reader([{ err: { InstructionError: [0, { Custom: 6012 }] }, confirmationStatus: "confirmed" }]);
    const out = await waitForSignature(r, "sig", fast);
    assert.equal(out.status, "failed");
    assert.ok(out.err);
  });
  it("keeps polling through a rate-limited RPC and times out without calling it a failure", async () => {
    let t = 0;
    const r = reader([new Error("429 Too Many Requests")]);
    const out = await waitForSignature(r, "sig", { ...fast, timeoutMs: 10, now: () => (t += 4) });
    assert.equal(out.status, "timeout");
    assert.ok(r.calls() >= 2);
  });
});
