import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mergeWalletSession, parseStoredWalletSession, serializeWalletSession, shouldReuseAuthToken } from "./wallet-session.ts";

const address = "DKA9RkGvaW4isyj5xdiZ2oGVUkD1UL64Ha1BazXZFD6y";

describe("stored wallet session", () => {
  it("restores an address and auth token", () => {
    const session = parseStoredWalletSession(JSON.stringify({ address, authToken: "token-12345678" }));
    assert.deepEqual(session, { address, authToken: "token-12345678" });
  });

  it("keeps the wallet base and the learned reauth support", () => {
    const saved = { address, authToken: "token-12345678", walletUriBase: "https://wallet.example/mwa", reauth: "ok" as const };
    assert.deepEqual(parseStoredWalletSession(serializeWalletSession(saved)), saved);
    assert.equal(parseStoredWalletSession(JSON.stringify({ address, authToken: "token-12345678", reauth: "maybe" }))?.reauth, undefined);
  });

  it("drops a missing token, a short token, or a bad address", () => {
    assert.equal(parseStoredWalletSession(null), null);
    assert.equal(parseStoredWalletSession("{"), null);
    assert.equal(parseStoredWalletSession(JSON.stringify({ address, authToken: "short" })), null);
    assert.equal(parseStoredWalletSession(JSON.stringify({ address: "not-a-key", authToken: "token-12345678" })), null);
  });
});

describe("shouldReuseAuthToken", () => {
  const tok = "token-12345678";
  it("never probes sessions saved before the field existed, or Phantom", () => {
    assert.equal(shouldReuseAuthToken({ address, authToken: tok }), false);
    assert.equal(shouldReuseAuthToken({ address, authToken: tok, walletUriBase: "https://phantom.app/ul/v1" }), false);
  });
  it("tries a new connection to another wallet, and trusts what it learned", () => {
    assert.equal(shouldReuseAuthToken({ address, authToken: tok, walletUriBase: "https://seedvault.example" }), true);
    assert.equal(shouldReuseAuthToken({ address, authToken: tok, walletUriBase: "https://seedvault.example", reauth: "declined" }), false);
    assert.equal(shouldReuseAuthToken({ address, authToken: tok, reauth: "ok" }), true);
  });
  it("merges a rotated token and ignores a bad one", () => {
    const base = { address, authToken: tok };
    assert.equal(mergeWalletSession(base, { authToken: "rotated-token-1" }).authToken, "rotated-token-1");
    assert.equal(mergeWalletSession(base, { authToken: "x" }).authToken, tok);
    assert.equal(mergeWalletSession(base, { reauth: "declined" }).reauth, "declined");
  });
});
