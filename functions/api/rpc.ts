import {PUBLIC_DEVNET_RPC, checkRpcBody, jsonRpcError} from '../../shared/pm-amm/rpc-proxy';

type Env = {SOLANA_RPC_URL?: string};

const MAX_RETRIES = 3;

function responseFrom(result: {status: number; body: string; headers: Record<string, string>}): Response {
  return new Response(result.body, {status: result.status, headers: result.headers});
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function forward(upstream: string, body: string): Promise<Response> {
  let delay = 300;
  let last: Response | undefined;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    last = await fetch(upstream, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body,
    });
    if (last.status !== 429 && last.status !== 503) return last;
    if (attempt === MAX_RETRIES) return last;
    const retryAfter = Number(last.headers.get('retry-after'));
    const wait = Number.isFinite(retryAfter) && retryAfter >= 0 ? Math.min(retryAfter * 1000, 8000) : delay;
    await sleep(wait);
    delay = Math.min(delay * 2, 4000);
  }
  return last ?? new Response(JSON.stringify({error: 'upstream unavailable'}), {
    status: 502,
    headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'},
  });
}

export const onRequest: PagesFunction<Env> = async (context) => {
  if (context.request.method !== 'POST') {
    return responseFrom(jsonRpcError(405, 'method not allowed'));
  }
  const lengthHeader = Number(context.request.headers.get('content-length') || 0);
  if (Number.isFinite(lengthHeader) && lengthHeader > 64 * 1024) {
    return responseFrom(jsonRpcError(413, 'payload too large'));
  }
  const raw = await context.request.arrayBuffer();
  const checked = checkRpcBody(raw);
  if (!checked.ok) return responseFrom(jsonRpcError(checked.status, checked.error));
  const configured = context.env.SOLANA_RPC_URL?.trim();
  const upstream = configured && configured.length > 0 ? configured : PUBLIC_DEVNET_RPC;
  try {
    const upstreamRes = await forward(upstream, checked.body);
    const payload = await upstreamRes.arrayBuffer();
    return new Response(payload, {
      status: upstreamRes.status,
      headers: {
        'content-type': upstreamRes.headers.get('content-type') || 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      },
    });
  } catch {
    // Do not include the upstream URL (it may contain a secret).
    return responseFrom(jsonRpcError(502, 'upstream unavailable'));
  }
};
