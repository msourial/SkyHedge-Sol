/** US cities from mobile display-units. Keep this list in sync; do not import shared/cities.ts here (Node crypto). */
const US = new Set([
  "New York", "Dallas", "Des Moines", "Chicago", "Miami", "Seattle", "Los Angeles", "Boston", "Austin",
]);

/** Half-inch steps that land on a whole tenth of a millimetre: 0.5, 1, 2. */
export function exactInchAmount(mm: number): string | null {
  const tenths = Math.round(mm * 10);
  if (Math.abs(mm * 10 - tenths) > 1e-6 || tenths % 127 !== 0) return null;
  const inches = tenths / 254;
  return Number.isInteger(inches) ? String(inches) : inches.toFixed(1);
}

/** True when a US rain/snow threshold is a half-inch step that NOAA can record exactly (0.5, 1, 2, …). */
export function isExactInchRain(thresholdTenths: number): boolean {
  return exactInchAmount(thresholdTenths / 10) !== null;
}

/** US rain strikes that would display as a converted fraction, e.g. 0.39 in or 0.98 in. Canada stays metric. Other perils are not inch rain. */
export function isUsNonRoundInchRain(spec: { city: string; thresholdTenths: number; peril?: string }): boolean {
  if (spec.peril && spec.peril !== "rain") return false;
  return US.has(spec.city) && !isExactInchRain(spec.thresholdTenths);
}
