import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRpcFetch, resolveBrowserRpc, subscriptionWs} from './rpc-fetch';
import {PUBLIC_DEVNET_RPC, PUBLIC_DEVNET_WS} from './rpc-proxy';

function jsonResponse(status: number, body: unknown, headers?: Record<string, string>) {
  return new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json', ...headers}});
}

test('proxy HTTP endpoints subscribe on public Devnet, not the proxy path', () => {
  assert.equal(subscriptionWs('https://skyhedge.app/api/rpc'), PUBLIC_DEVNET_WS);
  assert.equal(subscriptionWs('/api/rpc'), PUBLIC_DEVNET_WS);
  assert.equal(subscriptionWs(PUBLIC_DEVNET_RPC), undefined);
});

test('resolveBrowserRpc uses the proxy only when enabled', () => {
  assert.equal(resolveBrowserRpc(), PUBLIC_DEVNET_RPC);
  assert.equal(resolveBrowserRpc({proxyEnabled: false}), PUBLIC_DEVNET_RPC);
  assert.equal(resolveBrowserRpc({proxyEnabled: true, origin: 'https://skyhedge-demo.pages.dev'}), 'https://skyhedge-demo.pages.dev/api/rpc');
  assert.equal(resolveBrowserRpc({proxyEnabled: true}), '/api/rpc');
});

test('retries a 429 then succeeds without falling back', async () => {
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    if (calls.length < 3) return jsonResponse(429, {error: 'busy'}, {'retry-after': '0'});
    return jsonResponse(200, {jsonrpc: '2.0', result: 1});
  };
  const rpcFetch = createRpcFetch({
    proxyEnabled: true,
    proxyUrl: '/api/rpc',
    fallbackUrl: PUBLIC_DEVNET_RPC,
    sleep: async () => undefined,
  }, fetchImpl);
  const res = await rpcFetch('/api/rpc', {method: 'POST', body: '{}'});
  assert.equal(res.status, 200);
  assert.deepEqual(calls, ['/api/rpc', '/api/rpc', '/api/rpc']);
});

test('falls back to public Devnet after the proxy is exhausted', async () => {
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    if (url === '/api/rpc') return jsonResponse(503, {error: 'down'});
    return jsonResponse(200, {jsonrpc: '2.0', result: 'ok'});
  };
  const rpcFetch = createRpcFetch({
    proxyEnabled: true,
    proxyUrl: '/api/rpc',
    fallbackUrl: PUBLIC_DEVNET_RPC,
    maxRetries: 1,
    sleep: async () => undefined,
  }, fetchImpl);
  const res = await rpcFetch('/ignored', {method: 'POST', body: '{}'});
  assert.equal(res.status, 200);
  assert.equal(calls.at(-1), PUBLIC_DEVNET_RPC);
  assert.ok(calls.filter(url => url === '/api/rpc').length >= 2);
});
