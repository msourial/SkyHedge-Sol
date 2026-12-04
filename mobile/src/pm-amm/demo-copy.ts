import { WELCOME_SLOGAN } from "../../../shared/ui-copy.ts";

export const HERO_TAGLINE = WELCOME_SLOGAN;
export const DEVNET_NOTE = "Solana Devnet only. Test mUSDC, no real money.";
export const PRICE_NOTE = "Price / 100 is the mUSDC quoted to receive 100 mUSDC if this side wins. Chance is the pool price, not a forecast.";
export const LOT_PAYOUT_RAW = 100_000_000;

export const PERIL_ORDER = ["rain", "wind", "snow", "heat", "cold"] as const;

/** Cities the demo leads with. Names absent from the catalog are not shown. */
export const CITY_LEAD = ["New York", "Toronto", "Dallas", "Dubai", "Chicago", "Montreal"] as const;

export function perilSoonCopy(label: string, city: string): string {
  return `No ${label.toLowerCase()} markets in ${city} yet.`;
}

export function tenorSoonCopy(tenor: "weekly" | "monthly", city: string): string {
  return tenor === "monthly" ? `No monthly markets in ${city} yet.` : `No weekly markets in ${city} yet.`;
}
