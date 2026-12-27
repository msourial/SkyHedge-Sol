/** Catalog peril for a PREDICT pm-AMM market. Omitted means rain, so existing names stay valid. */
export const PM_PERILS = ["rain", "wind", "snow", "heat", "cold"] as const;
export type PmPeril = (typeof PM_PERILS)[number];

export function isPmPeril(value: string): value is PmPeril {
  return (PM_PERILS as readonly string[]).includes(value);
}

export function specPeril(spec: { peril?: PmPeril }): PmPeril {
  return spec.peril ?? "rain";
}

/** US display uses inches, mph, and °F. Everyone else stays metric. */
export const IMPERIAL_CITIES = new Set([
  "New York", "Dallas", "Des Moines", "Chicago", "Miami", "Seattle", "Los Angeles", "Boston", "Austin",
]);

export interface StoredTrigger {
  amount: string;
  unit: string;
  label: string;
  more: string;
  below: string;
}

const plain = (n: number) => Number.isInteger(n) ? String(n) : n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const places = (n: number, digits: number) => n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const face = (amount: string, unit: string, more: string, below = unit, label = `${amount} ${unit}`): StoredTrigger => ({ amount, unit, label, more, below });

/**
 * thresholdTenths is tenths of the peril's metric unit, not always millimetres.
 * Rain: mm. Snow: cm. Wind gust: km/h. Heat and cold: °C.
 */
export function formatStoredTrigger(imperial: boolean, peril: Exclude<PmPeril, "rain">, tenths: number): StoredTrigger {
  const metric = tenths / 10;
  if (peril === "snow") {
    if (imperial) {
      const inches = metric / 2.54;
      const half = Math.round(inches * 2) / 2;
      const amount = Math.abs(inches - half) < 0.02 ? (Number.isInteger(half) ? String(half) : half.toFixed(1)) : places(inches, 2);
      return face(amount, "in", "in or more");
    }
    return face(plain(metric), "cm", "cm or more");
  }
  if (peril === "wind") {
    if (imperial) return face(String(Math.round(metric * 0.621371)), "mph", "mph or more");
    return face(plain(metric), "km/h", "km/h or more");
  }
  const degrees = imperial ? String(Math.round(metric * 9 / 5 + 32)) : plain(metric);
  const unit = imperial ? "°F" : "°C";
  const label = `${degrees}${unit}`;
  if (peril === "cold") return face(degrees, unit, `${unit} or below`, unit, label);
  return face(degrees, unit, `${unit} or above`, unit, label);
}

export function noaaDataType(spec: { peril?: PmPeril }): "PRCP" | "SNOW" | "WSF5" | "TMAX" | "TMIN" {
  switch (specPeril(spec)) {
    case "snow": return "SNOW";
    case "wind": return "WSF5";
    case "heat": return "TMAX";
    case "cold": return "TMIN";
    default: return "PRCP";
  }
}

/** Cold is at or below. Every other peril is at or above, matching today's GE rain names. */
export function comparatorToken(spec: { peril?: PmPeril }): "GE" | "LE" {
  return specPeril(spec) === "cold" ? "LE" : "GE";
}

export function nameKind(spec: { peril?: PmPeril; historicalDemo?: boolean; source?: string }): string {
  const peril = specPeril(spec);
  if (peril !== "rain") return peril.toUpperCase();
  if (spec.historicalDemo) return "DEMO";
  if (spec.source === "eccc") return "PREC";
  return "RAIN";
}

export function perilLabel(peril: PmPeril): string {
  if (peril === "rain") return "Rain";
  if (peril === "wind") return "Wind";
  if (peril === "snow") return "Snow";
  if (peril === "heat") return "Heat";
  return "Cold";
}

/** Yes/No wording. Cold wins at or below the strike; every other peril wins at or above. */
export function sidePhrase(peril: PmPeril, yes: boolean): string {
  if (peril === "cold") return yes ? "at or below" : "above";
  return yes ? "at or above" : "below";
}

export function observationUnit(spec: { peril?: PmPeril }): string {
  const peril = specPeril(spec);
  if (peril === "wind") return "km/h";
  if (peril === "heat" || peril === "cold") return "°C";
  if (peril === "snow") return "cm";
  return "mm";
}

/** Short ladder phrase. Heat is a maximum. Cold is a minimum. */
export function comparisonPhrase(peril: PmPeril): string {
  if (peril === "heat") return "max at or above";
  if (peril === "cold") return "min at or below";
  if (peril === "wind") return "gust at least";
  return "at least";
}

/** Reads as a plain clause after "Pays if": "at least 2 in of snow falls". */
export function strikeCondition(peril: PmPeril, amount: string): string {
  if (peril === "snow") return `at least ${amount} of snow falls`;
  if (peril === "wind") return `a wind gust of at least ${amount} is recorded`;
  if (peril === "heat") return `the temperature reaches at least ${amount}`;
  if (peril === "cold") return `the temperature drops to ${amount} or below`;
  return `at least ${amount} of rain falls`;
}
