export type SignatureStatusReader = {
  getSignatureStatuses(signatures: string[], config?: { searchTransactionHistory?: boolean }): Promise<{ value: ({ err: unknown; confirmationStatus?: string | null } | null)[] }>;
};
export type ConfirmOutcome = { status: "confirmed" | "failed" | "timeout"; err?: unknown };

/**
 * Confirm a signature by polling getSignatureStatuses, which survives the public Devnet RPC's 429s and
 * dropped websockets better than confirmTransaction. Success is the confirmed level; the wallet already
 * broadcast the transaction, so this only reads the chain.
 */
export async function waitForSignature(
  reader: SignatureStatusReader,
  signature: string,
  options: { timeoutMs?: number; intervalMs?: number; sleep?: (ms: number) => Promise<void>; now?: () => number } = {},
): Promise<ConfirmOutcome> {
  const timeoutMs = options.timeoutMs ?? 60_000;
  const intervalMs = options.intervalMs ?? 2_000;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const now = options.now ?? Date.now;
  const started = now();
  for (;;) {
    try {
      const { value } = await reader.getSignatureStatuses([signature], { searchTransactionHistory: true });
      const status = value[0];
      if (status?.err) return { status: "failed", err: status.err };
      if (status && (status.confirmationStatus === "confirmed" || status.confirmationStatus === "finalized")) return { status: "confirmed" };
    } catch {
      // A busy or rate-limited RPC is not a failed purchase. Keep polling until the deadline.
    }
    if (now() - started >= timeoutMs) return { status: "timeout" };
    await sleep(intervalMs);
  }
}
