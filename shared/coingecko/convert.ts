/** 1 mUSDC is treated as 1 USD. Devnet mUSDC is a test token, not a mainnet dollar. */
export function musdcToUsd(musdc: number): number {
  if (!Number.isFinite(musdc) || musdc < 0) throw Error("Invalid mUSDC amount");
  return musdc;
}

export function usdToSol(usd: number, solUsd: number): number {
  if (!Number.isFinite(solUsd) || solUsd <= 0) throw Error("Invalid SOL price");
  if (!Number.isFinite(usd) || usd < 0) throw Error("Invalid USD amount");
  return usd / solUsd;
}

export function formatSol(sol: number): string {
  if (!Number.isFinite(sol) || sol < 0) return "—";
  return `${sol.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} SOL`;
}

/** Cost to receive 100 mUSDC, and that 100 mUSDC payout, both in SOL. No premium means no SOL figure. */
export function strikeSol(premiumRawFor100: number | null, solUsd: number | null): { cost: string; payout: string } {
  if (premiumRawFor100 == null || solUsd == null) return { cost: "—", payout: "—" };
  return { cost: formatSol(usdToSol(premiumRawFor100 / 1_000_000, solUsd)), payout: formatSol(usdToSol(100, solUsd)) };
}

export function formatSolAmount(sol: number): string {
  if (!Number.isFinite(sol) || sol < 0) return "—";
  return sol.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

export function hedgeTotals(input: { amountMusdc: number; pricePer100Musdc: number | null; solUsd: number | null }): {
  costMusdc: number | null;
  payoutMusdc: number;
  costSol: string;
  payoutSol: string;
} {
  if (!Number.isFinite(input.amountMusdc) || input.amountMusdc < 0) throw Error("Invalid hedge amount");
  const costMusdc = input.pricePer100Musdc == null ? null : input.amountMusdc * input.pricePer100Musdc / 100;
  const costSol = costMusdc == null || input.solUsd == null ? "—" : formatSol(usdToSol(costMusdc, input.solUsd));
  const payoutSol = input.solUsd == null ? "—" : formatSol(usdToSol(input.amountMusdc, input.solUsd));
  return { costMusdc, payoutMusdc: input.amountMusdc, costSol, payoutSol };
}
