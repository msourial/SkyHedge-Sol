/** Public hedge link. Market, side and budget only — never a wallet. */
export const SHARE_ORIGIN = "https://skyhedge.app/app";

const BUDGET = /^\d+(\.\d{1,6})?$/;

export function budgetParam(amount: string): string | undefined {
  if (!BUDGET.test(amount) || Number(amount) <= 0) return undefined;
  return amount;
}

export function shareHedgeUrl(input: { market: string; side: "yes" | "no"; budget?: string }): string {
  const params = new URLSearchParams();
  params.set("market", input.market);
  params.set("side", input.side);
  const budget = input.budget ? budgetParam(input.budget) : undefined;
  if (budget) params.set("budget", budget);
  return `${SHARE_ORIGIN}?${params.toString()}`;
}

export function shareMessage(input: { city: string; kind?: "rain" | "precipitation" | "wind" | "snow" | "heat" | "cold"; side: "Yes" | "No"; trigger: string; window: string; url: string; budget?: string }): string {
  const budget = input.budget ? ` Budget ${input.budget} mUSDC.` : "";
  return `${input.city} ${input.kind ?? "rain"} hedge: ${input.side}, ${input.trigger}, ${input.window}.${budget} Solana Devnet only. ${input.url}`;
}

/** Reads market, side and budget. Any other query (wallet, owner, signature) is ignored. */
export function parseShareLink(raw: string, knownMarkets: readonly string[]): { market: string; side?: "yes" | "no"; budget?: string } | null {
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  if (url.origin !== "https://skyhedge.app") return null;
  const path = url.pathname.replace(/\/$/, "");
  if (path !== "/app") return null;
  const market = url.searchParams.get("market");
  if (!market || !knownMarkets.includes(market)) return null;
  const sideRaw = url.searchParams.get("side");
  const side = sideRaw === "yes" || sideRaw === "no" ? sideRaw : undefined;
  const budgetRaw = url.searchParams.get("budget") ?? undefined;
  const budget = budgetRaw && budgetParam(budgetRaw) ? budgetRaw : undefined;
  return { market, side, budget };
}
