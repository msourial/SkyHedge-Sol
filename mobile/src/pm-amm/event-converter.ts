import type { MarketSpec } from "../../../shared/pm-amm/spec.ts";

/** Format a market window as an explicit ISO date range for the Event payout chip. */
export function formatEventDateRange(spec: Pick<MarketSpec, "start" | "end">): string {
  return `${spec.start} – ${spec.end}`;
}

/** Deduplicated date chips derived strictly from active/supplied market windows (never hardcoded). */
export function eventConverterDates(dateLabel: string, extraDates: readonly string[] = []): string[] {
  const out: string[] = [];
  for (const label of [dateLabel, ...extraDates]) {
    const trimmed = label.trim();
    if (trimmed && !out.includes(trimmed)) out.push(trimmed);
  }
  return out;
}
