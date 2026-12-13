export type SolPrice =
  | { status: "missing"; solUsd: null }
  | { status: "reading"; solUsd: null }
  | { status: "offline"; solUsd: null }
  | { status: "ready"; solUsd: number; fetchedAt: number };

export function readProxyUrl(value: string | undefined): string {
  return (value ?? "").trim().replace(/\/$/, "");
}

/** Reads COINGECKO_PROXY_URL. An empty URL does not call the network. */
export async function loadSolPrice(proxyUrl: string | undefined, fetchImpl: typeof fetch = fetch): Promise<SolPrice> {
  const base = readProxyUrl(proxyUrl);
  if (!base) return { status: "missing", solUsd: null };
  try {
    const response = await fetchImpl(`${base}/api/coingecko`, { headers: { accept: "application/json" } });
    if (!response.ok) return { status: "offline", solUsd: null };
    const body = await response.json() as { solUsd?: unknown; fetchedAt?: unknown };
    if (typeof body.solUsd !== "number" || !Number.isFinite(body.solUsd) || body.solUsd <= 0) return { status: "offline", solUsd: null };
    return { status: "ready", solUsd: body.solUsd, fetchedAt: typeof body.fetchedAt === "number" ? body.fetchedAt : Date.now() };
  } catch {
    return { status: "offline", solUsd: null };
  }
}
