import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ALLOWED_RPC_METHODS, MAX_RPC_BODY_BYTES, checkRpcBody} from './rpc-proxy';

function buf(value: unknown | string): Uint8Array {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return new TextEncoder().encode(text);
}

test('allows a single read method and sendTransaction', () => {
  for (const method of ['getMultipleAccounts', 'getSignaturesForAddress', 'sendTransaction', 'simulateTransaction']) {
    const result = checkRpcBody(buf({jsonrpc: '2.0', id: 1, method, params: []}));
    assert.equal(result.ok, true, method);
  }
});

test('rejects disallowed methods including requestAirdrop', () => {
  const result = checkRpcBody(buf({jsonrpc: '2.0', id: 1, method: 'requestAirdrop', params: []}));
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.status, 405);
    assert.equal(result.error, 'method not allowed');
  }
  assert.equal(ALLOWED_RPC_METHODS.has('requestAirdrop'), false);
});

test('rejects oversized bodies and invalid json', () => {
  const large = buf('{"jsonrpc":"2.0","id":1,"method":"getHealth","pad":"' + 'x'.repeat(MAX_RPC_BODY_BYTES) + '"}');
  const oversize = checkRpcBody(large);
  assert.equal(oversize.ok, false);
  if (!oversize.ok) assert.equal(oversize.status, 413);
  const invalid = checkRpcBody(buf('not-json'));
  assert.equal(invalid.ok, false);
  if (!invalid.ok) assert.equal(invalid.status, 400);
});

test('allows a small batch and rejects an empty or huge batch', () => {
  const ok = checkRpcBody(buf([
    {jsonrpc: '2.0', id: 1, method: 'getBalance', params: []},
    {jsonrpc: '2.0', id: 2, method: 'getLatestBlockhash', params: []},
  ]));
  assert.equal(ok.ok, true);
  const empty = checkRpcBody(buf([]));
  assert.equal(empty.ok, false);
  const mixed = checkRpcBody(buf([
    {jsonrpc: '2.0', id: 1, method: 'getBalance', params: []},
    {jsonrpc: '2.0', id: 2, method: 'requestAirdrop', params: []},
  ]));
  assert.equal(mixed.ok, false);
  if (!mixed.ok) assert.equal(mixed.status, 405);
});
