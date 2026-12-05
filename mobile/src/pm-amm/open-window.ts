/** A window is past when its end date or its chain close time is already over. */
export function windowHasEnded(spec: { end: string; endTs: number }, nowSec: number): boolean {
  const today = new Date(nowSec * 1000).toISOString().slice(0, 10);
  return spec.end < today || spec.endTs <= nowSec;
}
