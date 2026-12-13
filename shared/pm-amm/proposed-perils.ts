import { localMidnight, type MarketSpec } from "./spec.ts";
import type { PmPeril } from "./peril.ts";

export const OPENS_SOON_NOTE = "Opens soon on Devnet";

/**
 * One window for every Soon ladder and for the demo market.
 * Switch the dates here. Trading ends one second before station-local
 * midnight on `start`. These triggers are round proposals, not a climate study.
 *
 * The listed rain window of 14–16 Dec 2026 stops trading at 2026-12-14T04:59:59Z
 * (11:59:59 PM ET on 13 Dec). This constant is the following Monday–Wednesday.
 */
export const PROPOSED_WINDOW = { start: "2026-12-21", end: "2026-12-23" } as const;

const NYC = { city: "New York", station: "USW00094728", stationName: "NY CITY CNTRL PARK", timeZone: "America/New_York" } as const;
const TORONTO = { city: "Toronto", station: "6158731", stationName: "TORONTO INTL A", timeZone: "America/Toronto", source: "eccc" as const };
const MONTREAL = { city: "Montreal", station: "7025251", stationName: "MONTREAL INTL A", timeZone: "America/Toronto", source: "eccc" as const };

/**
 * Tenths of the peril metric: wind km/h, snow cm, heat and cold °C.
 * New York values are the tenths that display as 40 mph, 2 in, 60°F and 25°F.
 */
const NYC_TRIGGERS: Record<Exclude<PmPeril, "rain">, readonly number[]> = {
  wind: [644],
  snow: [51],
  heat: [156],
  cold: [-39],
};
const CANADA_TRIGGERS: Record<Exclude<PmPeril, "rain">, readonly number[]> = {
  wind: [600, 800, 1000],
  snow: [50, 100, 150],
  heat: [300, 320, 350],
  cold: [0, -50, -100],
};

export interface ProposedMarket {
  proposed: true;
  spec: MarketSpec;
}

function placeRows(
  place: { city: string; station: string; stationName: string; timeZone: string; source?: "eccc" },
  triggers: Record<Exclude<PmPeril, "rain">, readonly number[]>,
): ProposedMarket[] {
  const endTs = localMidnight(PROPOSED_WINDOW.start, place.timeZone) - 1;
  const rows: ProposedMarket[] = [];
  for (const peril of Object.keys(triggers) as (keyof typeof triggers)[]) {
    for (const thresholdTenths of triggers[peril]) {
      const spec: MarketSpec = {
        city: place.city,
        station: place.station,
        stationName: place.stationName,
        timeZone: place.timeZone,
        start: PROPOSED_WINDOW.start,
        end: PROPOSED_WINDOW.end,
        endTs,
        thresholdTenths,
        peril,
      };
      if (place.source) spec.source = place.source;
      rows.push({ proposed: true, spec });
    }
  }
  return rows;
}

/** On-screen Soon ladders. Not the creation set. */
export function proposedMarkets(): ProposedMarket[] {
  return [
    ...placeRows(NYC, NYC_TRIGGERS),
    ...placeRows(TORONTO, CANADA_TRIGGERS),
    ...placeRows(MONTREAL, CANADA_TRIGGERS),
  ];
}

/** The one market `scripts/pm-amm/create-perils.ts` may create. NYC Central Park snow, 2 in (5.1 cm). */
export function demoMarkets(): ProposedMarket[] {
  const snow = proposedFor("New York", "snow").filter((spec) => spec.thresholdTenths === 51);
  if (snow.length !== 1) throw Error("Demo set must be the single New York 2 in snow market");
  return [{ proposed: true, spec: snow[0] }];
}

export function proposedFor(city: string, peril: PmPeril): MarketSpec[] {
  if (peril === "rain") return [];
  return proposedMarkets().filter((row) => row.spec.city === city && row.spec.peril === peril).map((row) => row.spec);
}
