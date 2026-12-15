import { describeChainError, TransactionFailedError } from "./buy-phase.ts";

export const BUY_DID_NOT_LAND = "This buy didn't go through. Nothing was charged.";
/** The signed buy is known never to have landed (refused, never sent, or its blockhash expired). */
export class BuyDidNotLandError extends Error {
  constructor(message: string = BUY_DID_NOT_LAND) {
    super(message);
    this.name = "BuyDidNotLandError";
  }
}

export type StatusValue = { err: unknown; confirmationStatus?: string | null } | null;
export type BroadcastEndpoint = {
  url: string;
  sendRawTransaction(raw: Uint8Array, options: { skipPreflight: boolean; preflightCommitment: "confirmed"; maxRetries: number }): Promise<string>;
  getSignatureStatuses(signatures: string[], config?: { searchTransactionHistory: boolean }): Promise<{ value: StatusValue[] }>;
  getBlockHeight(commitment?: "confirmed"): Promise<number>;
};
export type BroadcastOutcome =
  | { status: "confirmed"; signature: string }
  | { status: "failed"; signature: string; err: unknown }
  | { status: "rejected"; message: string }
  | { status: "expired"; signature?: string }
  | { status: "timeout"; signature?: string };

/** The wallet signed but Solana's preflight check refused the transaction, so it never entered the network. */
export function isPreflightRejection(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error);
  if (/blockhash not found/i.test(text)) return false;
  return /simulation failed|custom program error|insufficient funds|InstructionError/i.test(text);
}

/**
 * True only when the wallet says it does not offer sign_transactions at all. A person declining the prompt
 * (ERROR_NOT_SIGNED, "declined") must never trigger a second prompt, so declines are excluded.
 */
export function isSignOnlyUnsupported(error: unknown): boolean {
  const code = error && typeof error === "object" && "code" in error ? (error as { code: unknown }).code : undefined;
  const text = error instanceof Error ? error.message : String(error);
  if (/declin|reject|cancel|denied|not signed|user/i.test(text) && !/not supported|unsupported/i.test(text)) return false;
  if (code === -32601) return true;
  return /method not found|not supported|unsupported|not implemented|ERROR_NOT_SUPPORTED/i.test(text);
}

export type BroadcastOptions = {
  endpoints: BroadcastEndpoint[];
  raw: Uint8Array;
  lastValidBlockHeight: number;
  onSignature?: (signature: string) => void;
  onSent?: () => void;
  pollMs?: number;
  maxMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
};

/**
 * Send a wallet-signed transaction ourselves and keep it moving until it is confirmed or its blockhash
 * expires. The first send runs Solana's preflight check; later rounds rebroadcast the same signed bytes
 * to every endpoint (skipping preflight) so one rate-limited or lagging RPC cannot drop the buy.
 */
export async function broadcastUntilConfirmed(options: BroadcastOptions): Promise<BroadcastOutcome> {
  const { endpoints, raw, lastValidBlockHeight } = options;
  const pollMs = options.pollMs ?? 2_000;
  const maxMs = options.maxMs ?? 150_000;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const now = options.now ?? Date.now;
  const started = now();
  let signature: string | undefined;

  const readStatus = async (): Promise<BroadcastOutcome | null> => {
    if (!signature) return null;
    for (const endpoint of endpoints) {
      try {
        const status = (await endpoint.getSignatureStatuses([signature], { searchTransactionHistory: true })).value[0];
        if (status?.err) return { status: "failed", signature, err: status.err };
        if (status && (status.confirmationStatus === "confirmed" || status.confirmationStatus === "finalized")) return { status: "confirmed", signature };
        // Not seen here (a lagging endpoint, or still processing): ask the next endpoint before giving up this round.
      } catch {
        // Try the next endpoint.
      }
    }
    return null;
  };

  for (;;) {
    if (!signature) {
      let rejections = 0;
      let rejectionMessage = "";
      for (const endpoint of endpoints) {
        try {
          signature = await endpoint.sendRawTransaction(raw, { skipPreflight: false, preflightCommitment: "confirmed", maxRetries: 5 });
          options.onSignature?.(signature);
          options.onSent?.();
          break;
        } catch (error) {
          if (isPreflightRejection(error)) {
            rejections += 1;
            rejectionMessage = error instanceof Error ? error.message : String(error);
          }
          // Rate limit, timeout or a lagging endpoint: try the next one, then the next round.
        }
      }
      // One endpoint with stale state must not veto a good buy: reject only when every endpoint refused it.
      if (!signature && rejections === endpoints.length) return { status: "rejected", message: rejectionMessage };
    } else {
      await Promise.allSettled(endpoints.map((endpoint) => endpoint.sendRawTransaction(raw, { skipPreflight: true, preflightCommitment: "confirmed", maxRetries: 5 })));
    }

    const status = await readStatus();
    if (status) return status;

    for (const endpoint of endpoints) {
      try {
        const height = await endpoint.getBlockHeight("confirmed");
        if (height > lastValidBlockHeight) {
          // Expired. One last look in case it landed on the final block.
          return (await readStatus()) ?? { status: "expired", signature };
        }
        break;
      } catch {
        // Try the next endpoint.
      }
    }
    if (now() - started >= maxMs) return { status: "timeout", signature };
    await sleep(pollMs);
  }
}

/** Turn a broadcast outcome into the success signature or the errors the buy flow already understands. */
export function resolveBroadcast(outcome: BroadcastOutcome): string {
  switch (outcome.status) {
    case "confirmed":
      return outcome.signature;
    case "failed":
      throw new TransactionFailedError(describeChainError(outcome.err), outcome.signature, true);
    case "rejected":
      throw new BuyDidNotLandError("This buy didn't go through. Solana refused it, so nothing was charged. Refresh the quote and try again.");
    case "expired":
      // Never landed and can no longer land, so no signature is attached and the pending block clears itself.
      throw new BuyDidNotLandError();
    case "timeout":
      if (outcome.signature) throw new TransactionFailedError("Solana did not confirm the transaction in time.", outcome.signature);
      throw new BuyDidNotLandError("This buy didn't go through. Devnet could not be reached, so nothing was charged.");
  }
}
