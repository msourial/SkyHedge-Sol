import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mergeWalletSession, parseStoredWalletSession, serializeWalletSession, shouldReuseAuthToken, walletAssociationConfig, type StoredWalletSession } from "./wallet-session.ts";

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

describe("walletAssociationConfig", () => {
  const tok = "token-12345678";
  it("pins signing to the connected wallet's saved base (Seed Vault Wallet)", () => {
    assert.deepEqual(walletAssociationConfig({ walletUriBase: "https://seedvault.example/mwa" }), { baseUri: "https://seedvault.example/mwa" });
    assert.deepEqual(walletAssociationConfig({ walletUriBase: "https://phantom.app/ul/v1" }), { baseUri: "https://phantom.app/ul/v1" });
  });
  it("omits baseUri when the session has none, so the old default-handler behaviour stays", () => {
    assert.equal(walletAssociationConfig({ address, authToken: tok } as StoredWalletSession), undefined);
    assert.equal(walletAssociationConfig({ walletUriBase: "" }), undefined);
  });
  it("sends no baseUri on a fresh connect or after disconnect clears the session", () => {
    assert.equal(walletAssociationConfig(null), undefined);
    assert.equal(walletAssociationConfig(undefined), undefined);
    // Disconnect deletes the stored session, so the next load returns null.
    assert.equal(walletAssociationConfig(parseStoredWalletSession(null)), undefined);
  });
  it("never forwards a base that is not https, which the native intent would reject", () => {
    assert.equal(walletAssociationConfig({ walletUriBase: "solana-wallet:/" }), undefined);
    assert.equal(walletAssociationConfig({ walletUriBase: "http://wallet.example" }), undefined);
  });
  it("keeps Seed Vault Wallet on MWA 2.0 token reuse while Phantom keeps the connect step", () => {
    assert.equal(shouldReuseAuthToken({ address, authToken: tok, walletUriBase: "https://seedvault.example/mwa" }), true);
    assert.equal(shouldReuseAuthToken({ address, authToken: tok, walletUriBase: "https://phantom.app/ul/v1" }), false);
  });
});
