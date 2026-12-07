/** Shared allowlist and payload checks for the Devnet JSON-RPC proxy. No secrets here. */

export const PUBLIC_DEVNET_RPC = 'https://api.devnet.solana.com';
export const PUBLIC_DEVNET_WS = 'wss://api.devnet.solana.com';
export const MAX_RPC_BODY_BYTES = 64 * 1024;
export const MAX_RPC_BATCH = 32;

/** Read methods plus the two write-adjacent calls the web app needs to trade and simulate. */
export const ALLOWED_RPC_METHODS = new Set([
  'getAccountInfo',
  'getMultipleAccounts',
  'getMultipleAccountsInfo',
  'getBalance',
  'getTokenAccountBalance',
  'getTokenAccountsByOwner',
  'getLatestBlockhash',
  'getLatestBlockhashAndContext',
  'getSignatureStatuses',
  'getSignaturesForAddress',
  'getTransaction',
  'getTransactionCount',
  'getSlot',
  'getBlockHeight',
  'getEpochInfo',
  'getHealth',
  'getVersion',
  'getRecentPrioritizationFees',
  'getFeeForMessage',
  'getFees',
  'getRecentBlockhash',
  'isBlockhashValid',
  'getMinimumBalanceForRentExemption',
  'getConfirmedTransaction',
  'getConfirmedSignaturesForAddress2',
  'getProgramAccounts',
  'simulateTransaction',
  'sendTransaction',
]);

export type RpcCheck =
  | {ok: true; body: string}
  | {ok: false; status: number; error: string};

function methodOf(item: unknown): string | null {
  if (!item || typeof item !== 'object') return null;
  const method = (item as {method?: unknown}).method;
  return typeof method === 'string' ? method : null;
}

/** Validate a raw POST body. Never include upstream URLs or keys in the result. */
export function checkRpcBody(raw: ArrayBuffer | Uint8Array, byteLength = raw.byteLength): RpcCheck {
  if (byteLength > MAX_RPC_BODY_BYTES) return {ok: false, status: 413, error: 'payload too large'};
  let text: string;
  try {
    text = new TextDecoder().decode(raw instanceof ArrayBuffer ? new Uint8Array(raw) : raw);
  } catch {
    return {ok: false, status: 400, error: 'invalid json'};
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return {ok: false, status: 400, error: 'invalid json'};
  }
  const items = Array.isArray(parsed) ? parsed : [parsed];
  if (items.length === 0 || items.length > MAX_RPC_BATCH) {
    return {ok: false, status: 400, error: 'invalid batch'};
  }
  for (const item of items) {
    const method = methodOf(item);
    if (!method) return {ok: false, status: 400, error: 'invalid request'};
    if (!ALLOWED_RPC_METHODS.has(method)) return {ok: false, status: 405, error: 'method not allowed'};
  }
  return {ok: true, body: text};
}

export function jsonRpcError(status: number, error: string): {status: number; body: string; headers: Record<string, string>} {
  return {
    status,
    body: JSON.stringify({error}),
    headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'},
  };
}
