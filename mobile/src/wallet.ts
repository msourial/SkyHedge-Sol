import { transact } from "@solana-mobile/mobile-wallet-adapter-protocol-web3js";
import { PublicKey } from "@solana/web3.js";
import { Buffer } from "buffer";
import { VersionedTransaction } from "@solana/web3.js";
import { DEVNET_RPC_URLS, devnetConnection, getLatestBlockhashContextAnyRpc } from "./chain";

import { APP_IDENTITY } from "./wallet-identity";
import { describeChainError, TransactionFailedError } from "./buy-phase";
import { authorizeForSigning, DEVNET_CHAIN } from "./wallet-auth";
import { buildSignAndSendParams } from "./wallet-send";
import { shouldReuseAuthToken, type StoredWalletSession } from "./wallet-session";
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

/**
 * Let MWA sign and broadcast only after the customer explicitly confirms in their wallet, then confirm on chain
 * from the app. A wallet that accepts the saved auth token (MWA 2.0) shows one prompt, the signature.
 * Phantom shows its connect step first.
 */
export async function signAndConfirmDevnetTransaction(input: {
  transactionBase64: string;
  wallet: AuthorizedWallet;
  rpcUrl: string;
  onSignature?: (signature: string) => void;
  onPhase?: (phase: "waiting" | "sending" | "confirming") => void;
  onWalletUpdate?: (update: Partial<AuthorizedWallet>) => void;
}): Promise<string> {
  const transaction = VersionedTransaction.deserialize(Buffer.from(input.transactionBase64, "base64"));
  const { slot, url } = await getLatestBlockhashContextAnyRpc(Array.from(new Set([input.rpcUrl, ...DEVNET_RPC_URLS])));
  const connection = devnetConnection(url, "confirmed");
  const params = buildSignAndSendParams([transaction], slot);

  const attempt = (reuseToken: boolean) => transact(async (mobileWallet) => {
    let authorization;
    try {
      authorization = await authorizeForSigning(mobileWallet, input.wallet.authToken, reuseToken);
    } catch (reason) {
      if (reuseToken) throw new ReauthRefused(reason);
      throw reason;
    }
    const account = authorization.accounts[0];
    if (!account) throw new Error("The wallet session no longer has an approved account. Reconnect and try again.");
    const accountBytes = "publicKey" in account ? account.publicKey : Buffer.from(account.address, "base64");
    const address = new PublicKey(accountBytes).toBase58();
    if (address !== input.wallet.address) throw new Error("The active wallet changed. Reconnect before approving this transaction.");
    const update: Partial<AuthorizedWallet> = { authToken: authorization.auth_token };
    if (authorization.wallet_uri_base) update.walletUriBase = authorization.wallet_uri_base;
    if (reuseToken) update.reauth = "ok";
    input.onWalletUpdate?.(update);
    return mobileWallet.signAndSendTransactions(params);
  });

  input.onPhase?.("waiting");
  let signatures: string[];
  if (shouldReuseAuthToken(input.wallet)) {
    try {
      signatures = await attempt(true);
    } catch (reason) {
      if (!(reason instanceof ReauthRefused)) throw reason;
      // The wallet refused the saved token before asking for anything. Remember that, then use the full connect step.
      input.onWalletUpdate?.({ reauth: "declined" });
      signatures = await attempt(false);
    }
  } else {
    signatures = await attempt(false);
  }
  const signature = signatures[0];
  if (!signature) throw new Error("The wallet did not return a transaction signature.");
  input.onSignature?.(signature);
  input.onPhase?.("sending");
  input.onPhase?.("confirming");
  const outcome = await waitForSignature(connection, signature);
  if (outcome.status === "failed") throw new TransactionFailedError(describeChainError(outcome.err), signature, true);
  // Sent but not yet visible (timeout or a busy RPC). Keep the signature so the app can check the chain.
  if (outcome.status === "timeout") throw new TransactionFailedError("Solana did not confirm the transaction in time.", signature);
  return signature;
}
