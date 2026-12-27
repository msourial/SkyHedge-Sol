import { transact } from "@solana-mobile/mobile-wallet-adapter-protocol-web3js";
import { PublicKey } from "@solana/web3.js";
import { Buffer } from "buffer";
import { VersionedTransaction } from "@solana/web3.js";
import { DEVNET_RPC_URLS, devnetConnection, getLatestBlockhashContextAnyRpc } from "./chain";

import { APP_IDENTITY } from "./wallet-identity";
import { describeChainError, TransactionFailedError } from "./buy-phase";
import { authorizeForSigning, DEVNET_CHAIN } from "./wallet-auth";
import { buildSignAndSendParams } from "./wallet-send";
import { shouldReuseAuthToken, walletAssociationConfig, type StoredWalletSession } from "./wallet-session";
import { broadcastUntilConfirmed, isSignOnlyUnsupported, resolveBroadcast, type BroadcastEndpoint } from "./wallet-broadcast";
import { waitForSignature } from "./wallet-confirm";

export type AuthorizedWallet = StoredWalletSession;

export async function authorizeDevnetWallet(): Promise<AuthorizedWallet> {
  return transact(async (wallet) => {
    const result = await wallet.authorize({
      chain: DEVNET_CHAIN,
      identity: APP_IDENTITY,
    });
    const account = result.accounts[0];
    if (!account) throw new Error("The wallet did not return an account.");
    const publicKeyBytes = "publicKey" in account
      ? account.publicKey
      : Buffer.from(account.address, "base64");
    const session: AuthorizedWallet = { address: new PublicKey(publicKeyBytes).toBase58(), authToken: result.auth_token };
    if (result.wallet_uri_base) session.walletUriBase = result.wallet_uri_base;
    return session;
  });
}

class ReauthRefused extends Error {
  constructor(readonly cause2: unknown) {
    super("The wallet did not accept the saved connection.");
    this.name = "ReauthRefused";
  }
}

type FreshBlockhash = { blockhash: string; lastValidBlockHeight: number; slot: number };

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Devnet RPC timed out")), ms);
    promise.then((value) => { clearTimeout(timer); resolve(value); }, (error) => { clearTimeout(timer); reject(error); });
  });
}

/** A blockhash read right before the wallet signs, so the buy gets a full validity window. */
async function fetchFreshBlockhash(urls: string[]): Promise<FreshBlockhash> {
  let last: unknown;
  for (const url of urls) {
    try {
      const result = await withTimeout(devnetConnection(url, "confirmed").getLatestBlockhashAndContext("confirmed"), 6_000);
      return { blockhash: result.value.blockhash, lastValidBlockHeight: result.value.lastValidBlockHeight, slot: result.context.slot };
    } catch (error) {
      last = error;
    }
  }
  throw last instanceof Error ? last : new Error("Could not reach Devnet. Check your connection and try again.");
}

function endpointFor(url: string): BroadcastEndpoint {
  const connection = devnetConnection(url, "confirmed");
  return {
    url,
    sendRawTransaction: (raw, options) => withTimeout(connection.sendRawTransaction(raw, options), 12_000),
    getSignatureStatuses: (signatures, config) => withTimeout(connection.getSignatureStatuses(signatures, config), 8_000),
    getBlockHeight: (commitment) => withTimeout(connection.getBlockHeight(commitment), 8_000),
  };
}

type MobileWallet = Parameters<Parameters<typeof transact>[0]>[0];

/**
 * Open one wallet session, authorize inside it (silently where the wallet accepts the saved MWA 2.0 token,
 * otherwise a full connect step), check it is the same account, and run `action`.
 */
async function inWalletSession<R>(
  wallet: AuthorizedWallet,
  onWalletUpdate: ((update: Partial<AuthorizedWallet>) => void) | undefined,
  action: (mobileWallet: MobileWallet) => Promise<R>,
): Promise<R> {
  // Signing stays with the connected wallet; a session without a saved base keeps the old behaviour.
  const association = walletAssociationConfig(wallet);
  const attempt = (reuseToken: boolean) => transact(async (mobileWallet) => {
    let authorization;
    try {
      authorization = await authorizeForSigning(mobileWallet, wallet.authToken, reuseToken);
    } catch (reason) {
      if (reuseToken) throw new ReauthRefused(reason);
      throw reason;
    }
    const account = authorization.accounts[0];
    if (!account) throw new Error("The wallet session no longer has an approved account. Reconnect and try again.");
    const accountBytes = "publicKey" in account ? account.publicKey : Buffer.from(account.address, "base64");
    const address = new PublicKey(accountBytes).toBase58();
    if (address !== wallet.address) throw new Error("The active wallet changed. Reconnect before approving this transaction.");
    const update: Partial<AuthorizedWallet> = { authToken: authorization.auth_token };
    if (authorization.wallet_uri_base) update.walletUriBase = authorization.wallet_uri_base;
    if (reuseToken) update.reauth = "ok";
    onWalletUpdate?.(update);
    return action(mobileWallet);
  }, association);

  if (shouldReuseAuthToken(wallet)) {
    try {
      return await attempt(true);
    } catch (reason) {
      if (!(reason instanceof ReauthRefused)) throw reason;
      // The wallet refused the saved token before asking for anything. Remember that, then use the full connect step.
      onWalletUpdate?.({ reauth: "declined" });
    }
  }
  return attempt(false);
}

type SigningResult =
  | { kind: "signed"; raw: Uint8Array; lastValidBlockHeight: number }
  | { kind: "sent"; signature: string };

/**
 * The wallet only SIGNS (MWA sign_transactions); the app sends the signed bytes to Devnet itself, keeps
 * rebroadcasting until the transaction is confirmed or its blockhash expires, and confirms by polling.
 * Phantom's own sign-and-send relies on Phantom's rate-limited backend and can return a signature for a
 * transaction that never reached Solana. Only if the wallet does not offer sign_transactions do we fall back
 * to sign_and_send_transactions.
 */
export async function signAndConfirmDevnetTransaction(input: {
  transactionBase64: string;
  wallet: AuthorizedWallet;
  rpcUrl: string;
  onSignature?: (signature: string) => void;
  onPhase?: (phase: "waiting" | "sending" | "confirming") => void;
  onWalletUpdate?: (update: Partial<AuthorizedWallet>) => void;
}): Promise<string> {
  const urls = Array.from(new Set([input.rpcUrl, ...DEVNET_RPC_URLS]));
  const transaction = VersionedTransaction.deserialize(Buffer.from(input.transactionBase64, "base64"));
  if (transaction.message.staticAccountKeys[0]?.toBase58() !== input.wallet.address) {
    throw new Error("The transaction payer does not match your connected wallet.");
  }

  input.onPhase?.("waiting");
  const result = await inWalletSession<SigningResult>(input.wallet, input.onWalletUpdate, async (mobileWallet) => {
    // Fetch the blockhash only now, with the wallet session open, so the person's approval time is not spent against it.
    const fresh = await fetchFreshBlockhash(urls);
    transaction.message.recentBlockhash = fresh.blockhash;
    try {
      const [signed] = await mobileWallet.signTransactions({ transactions: [transaction] });
      if (!signed) throw new Error("The wallet did not return a signed transaction.");
      if (signed.message.staticAccountKeys[0]?.toBase58() !== input.wallet.address) throw new Error("The wallet signed with a different account. Nothing was sent.");
      if (signed.message.recentBlockhash !== fresh.blockhash) throw new Error("The wallet changed the transaction. Nothing was sent.");
      const payerSignature = signed.signatures[0];
      if (!payerSignature || payerSignature.every((byte) => byte === 0)) throw new Error("The wallet returned an unsigned transaction. Nothing was sent.");
      return { kind: "signed", raw: signed.serialize(), lastValidBlockHeight: fresh.lastValidBlockHeight };
    } catch (reason) {
      if (!isSignOnlyUnsupported(reason)) throw reason;
    }
    // This wallet has no sign_transactions. Same session, same fresh blockhash, wallet-side send.
    const [signature] = await mobileWallet.signAndSendTransactions(buildSignAndSendParams([transaction], fresh.slot));
    if (!signature) throw new Error("The wallet did not return a transaction signature.");
    return { kind: "sent", signature };
  });

  if (result.kind === "sent") {
    input.onSignature?.(result.signature);
    input.onPhase?.("sending");
    input.onPhase?.("confirming");
    const readers = urls.map((url) => devnetConnection(url, "confirmed"));
    const outcome = await waitForSignature({
      getSignatureStatuses: async (signatures, config) => {
        let last: unknown;
        for (const reader of readers) {
          try { return await reader.getSignatureStatuses(signatures, { searchTransactionHistory: config?.searchTransactionHistory ?? true }); } catch (error) { last = error; }
        }
        throw last instanceof Error ? last : new Error("All Devnet RPC endpoints failed");
      },
    }, result.signature);
    if (outcome.status === "failed") throw new TransactionFailedError(describeChainError(outcome.err), result.signature, true);
    if (outcome.status === "timeout") throw new TransactionFailedError("Solana did not confirm the transaction in time.", result.signature);
    return result.signature;
  }

  input.onPhase?.("sending");
  const outcome = await broadcastUntilConfirmed({
    endpoints: urls.map(endpointFor),
    raw: result.raw,
    lastValidBlockHeight: result.lastValidBlockHeight,
    onSignature: input.onSignature,
    onSent: () => input.onPhase?.("confirming"),
  });
  return resolveBroadcast(outcome);
}
