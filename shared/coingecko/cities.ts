export const HEDGE_CITIES = [
  { name: "New York", latitude: 40.7789, longitude: -73.9692 },
  { name: "Toronto", latitude: 43.6772, longitude: -79.6306 },
  { name: "Montreal", latitude: 45.4706, longitude: -73.7408 },
] as const;

export type HedgeCity = (typeof HEDGE_CITIES)[number]["name"];

function distance(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLon = (bLon - aLon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Nearest of New York, Toronto, and Montreal. */
export function nearestCity(latitude: number, longitude: number): HedgeCity {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw Error("Invalid coordinates");
  let best: HedgeCity = HEDGE_CITIES[0].name;
  let bestDistance = Infinity;
  for (const city of HEDGE_CITIES) {
    const miles = distance(latitude, longitude, city.latitude, city.longitude);
    if (miles < bestDistance) {
      best = city.name;
      bestDistance = miles;
    }
  }
  return best;
}
