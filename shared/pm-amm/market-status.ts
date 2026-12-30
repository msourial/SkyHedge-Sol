export type StatusKind = 'live' | 'soon' | 'closed';

export interface StatusChip {
  kind: StatusKind;
  label: string;
}

/** Green is only for a market that is open for trading. */
export function chainStatus(state: {resolved: boolean; expired: boolean} | null): StatusChip {
  if (!state) return {kind: 'closed', label: 'Live state unavailable'};
  if (state.resolved) return {kind: 'closed', label: 'Settled'};
  if (state.expired) return {kind: 'closed', label: 'Awaiting data'};
  return {kind: 'live', label: 'Trading open'};
}

export function plannedStatus(endTs: number, now: number): StatusChip {
  if (now >= endTs) return {kind: 'closed', label: 'Closed'};
  return {kind: 'soon', label: 'Soon'};
}

/** Whole minutes. A closed window does not count down. */
export function countdownLabel(endTs: number, now: number): string {
  const left = endTs - now;
  if (left <= 0) return 'Trading closed';
  const days = Math.floor(left / 86400);
  const hours = Math.floor((left % 86400) / 3600);
  const minutes = Math.floor((left % 3600) / 60);
  if (days > 0) return `Trading closes in ${days}d ${hours}h`;
  if (hours > 0) return `Trading closes in ${hours}h ${minutes}m`;
  return `Trading closes in ${Math.max(minutes, 1)}m`;
}
