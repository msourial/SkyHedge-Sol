import {PUBLIC_DEVNET_RPC, PUBLIC_DEVNET_WS} from './rpc-proxy';

export type RpcFetchOptions = {
  proxyUrl?: string;
  fallbackUrl?: string;
  proxyEnabled?: boolean;
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
};

const defaultSleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

function retryDelayMs(attempt: number, retryAfter: string | null, cap = 4000): number {
  const header = retryAfter ? Number(retryAfter) : NaN;
  if (Number.isFinite(header) && header >= 0) return Math.min(header * 1000, 8000);
  return Math.min(300 * 2 ** attempt, cap);
}

async function once(fetchImpl: typeof fetch, url: string, init?: RequestInit): Promise<Response> {
  return fetchImpl(url, init);
}

/**
 * Bounded retry on 429/503, then optional public-Devnet fallback if the proxy fails.
 * Never logs or returns the upstream URL.
 */
export function createRpcFetch(opts: RpcFetchOptions = {}, fetchImpl: typeof fetch = fetch): typeof fetch {
  const proxyUrl = opts.proxyUrl ?? '/api/rpc';
  const fallbackUrl = opts.fallbackUrl ?? PUBLIC_DEVNET_RPC;
  const proxyEnabled = opts.proxyEnabled ?? false;
  const maxRetries = opts.maxRetries ?? 3;
  const sleep = opts.sleep ?? defaultSleep;

  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const requested = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const primary = proxyEnabled ? proxyUrl : requested;
    const tryFallback = proxyEnabled && fallbackUrl && fallbackUrl !== primary;
    const urls = tryFallback ? [primary, fallbackUrl] : [primary];
    let last: Response | undefined;
    let lastError: unknown;
    for (let u = 0; u < urls.length; u++) {
      const url = urls[u];
      lastError = undefined;
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          const res = await once(fetchImpl, url, init);
          last = res;
          if (res.status !== 429 && res.status !== 503) return res;
          if (attempt === maxRetries) break;
          await sleep(retryDelayMs(attempt, res.headers.get('retry-after')));
        } catch (error) {
          lastError = error;
          if (attempt === maxRetries) break;
          await sleep(retryDelayMs(attempt, null));
        }
      }
      // Fall through to the public endpoint only after the proxy is exhausted.
      if (u === 0 && tryFallback) continue;
    }
    if (last) return last;
    throw lastError instanceof Error ? lastError : new Error('RPC request failed');
  };
}

/**
 * Account subscriptions cannot use the HTTP RPC proxy (it answers 405 on
 * WebSocket upgrade). Point those at public Devnet. HTTP reads stay on the proxy.
 */
export function subscriptionWs(httpEndpoint: string): string | undefined {
  if (!httpEndpoint || httpEndpoint.startsWith('/')) return PUBLIC_DEVNET_WS;
  try {
    const url = new URL(httpEndpoint);
    if (url.pathname === '/api/rpc' || url.pathname.endsWith('/api/rpc')) return PUBLIC_DEVNET_WS;
  } catch {
    return PUBLIC_DEVNET_WS;
  }
  return undefined;
}

/** Browser endpoint: same-origin proxy when enabled, otherwise public Devnet. */
export function resolveBrowserRpc(opts: {proxyEnabled?: boolean; fallback?: string; origin?: string} = {}): string {
  const fallback = opts.fallback ?? PUBLIC_DEVNET_RPC;
  if (!opts.proxyEnabled) return fallback;
  if (opts.origin) return `${opts.origin.replace(/\/$/, '')}/api/rpc`;
  if (typeof window !== 'undefined' && window.location?.origin) return `${window.location.origin}/api/rpc`;
  return '/api/rpc';
}
