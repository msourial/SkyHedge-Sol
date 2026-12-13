import { localMidnight, type MarketSpec } from "./spec.ts";
import type { PmPeril } from "./peril.ts";

export const OPENS_SOON_NOTE = "Opens soon on Devnet";

/**
 * Next Monday–Wednesday after the listed 14–16 Dec 2026 rain window.
 * That rain window stops trading at 2026-12-14T04:59:59Z, so these proposals
 * use the following week. Triggers are round proposals, not a climate study.
 */
export const PROPOSED_START = "2026-12-21";
export const PROPOSED_END = "2026-12-23";

const PLACES: { city: string; station: string; stationName: string; timeZone: string; source?: "eccc" }[] = [
  { city: "New York", station: "USW00094728", stationName: "NY CITY CNTRL PARK", timeZone: "America/New_York" },
  { city: "Toronto", station: "6158731", stationName: "TORONTO INTL A", timeZone: "America/Toronto", source: "eccc" },
  { city: "Montreal", station: "7025251", stationName: "MONTREAL INTL A", timeZone: "America/Toronto", source: "eccc" },
];

/** Tenths of the peril metric: wind km/h, snow cm, heat and cold °C. */
const TRIGGERS: Record<Exclude<PmPeril, "rain">, readonly number[]> = {
  wind: [600, 800, 1000],
  snow: [50, 100, 150],
  heat: [300, 320, 350],
  cold: [0, -50, -100],
};

export interface ProposedMarket {
  proposed: true;
  spec: MarketSpec;
}

export function proposedMarkets(): ProposedMarket[] {
  const rows: ProposedMarket[] = [];
  for (const place of PLACES) {
    const endTs = localMidnight(PROPOSED_START, place.timeZone) - 1;
    for (const peril of Object.keys(TRIGGERS) as (keyof typeof TRIGGERS)[]) {
      for (const thresholdTenths of TRIGGERS[peril]) {
        const spec: MarketSpec = {
          city: place.city,
          station: place.station,
          stationName: place.stationName,
          timeZone: place.timeZone,
          start: PROPOSED_START,
          end: PROPOSED_END,
          endTs,
          thresholdTenths,
          peril,
        };
        if (place.source) spec.source = place.source;
        rows.push({ proposed: true, spec });
      }
    }
  }
  return rows;
}

export function proposedFor(city: string, peril: PmPeril): MarketSpec[] {
  if (peril === "rain") return [];
  return proposedMarkets().filter((row) => row.spec.city === city && row.spec.peril === peril).map((row) => row.spec);
}
