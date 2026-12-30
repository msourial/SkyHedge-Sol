/** Dependency-free risk labels shared by the client helper and the Pages Function. */
export type RiskType = 'rain' | 'snow' | 'total precipitation' | 'heat' | 'cold' | 'wind';
type Peril = 'rain' | 'snow' | 'wind' | 'heat' | 'cold';
interface RiskEntry {name: string; spec: {source?: 'noaa' | 'eccc'; peril?: Peril; riskType?: RiskType}}
/** Explicit risk metadata wins; legacy RAIN/DEMO names describe rain only. Matches hedge-helper's marketRisk. */
export function marketRisk(entry: RiskEntry): RiskType | undefined {
  if (entry.spec.riskType) return entry.spec.riskType;
  const peril = entry.spec.peril;
  if (peril === 'snow' || peril === 'wind' || peril === 'heat' || peril === 'cold') return peril;
  if (peril === 'rain') return entry.spec.source === 'eccc' ? 'total precipitation' : 'rain';
  if (entry.spec.source === 'eccc' || /^PREC:/.test(entry.name)) return 'total precipitation';
  if (/^(RAIN|DEMO):/.test(entry.name)) return 'rain';
  if (/^WIND:/.test(entry.name)) return 'wind';
  if (/^SNOW:/.test(entry.name)) return 'snow';
  if (/^HEAT:/.test(entry.name)) return 'heat';
  if (/^COLD:/.test(entry.name)) return 'cold';
}
export const riskLabel = (risk?: RiskType) => risk === 'total precipitation' || risk === 'rain' ? 'rain' : risk ?? 'unspecified weather risk';
