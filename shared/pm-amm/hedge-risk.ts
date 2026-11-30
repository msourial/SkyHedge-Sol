/** Dependency-free risk labels shared by the client helper and the Pages Function. */
export type RiskType = 'rain' | 'snow' | 'total precipitation';
interface RiskEntry {name: string; spec: {source?: 'noaa' | 'eccc'; riskType?: RiskType}}
/** Explicit risk metadata wins; legacy RAIN/DEMO names describe rain only. */
export function marketRisk(entry: RiskEntry): RiskType | undefined {
  if (entry.spec.riskType) return entry.spec.riskType;
  if (entry.spec.source === 'eccc' || /^PREC:/.test(entry.name)) return 'total precipitation';
  if (/^(RAIN|DEMO):/.test(entry.name)) return 'rain';
}
export const riskLabel = (risk?: RiskType) => risk === 'total precipitation' ? 'total precipitation (rain plus melted snow)' : risk ?? 'unspecified weather risk';
