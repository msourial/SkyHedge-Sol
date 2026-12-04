import {AccountLayout} from '@solana/spl-token';
import type {Page} from '@playwright/test';
import {rpcAccounts, catalog} from './pm-fixture';

export async function mockChain(page: Page, opts?: {settled?: Record<string, number>}) {
  const accounts = await rpcAccounts(undefined, 0, opts?.settled);
  await page.routeWebSocket('wss://api.devnet.solana.com/**', ws => {
    ws.onMessage(data => {
      const req = JSON.parse(String(data));
      ws.send(JSON.stringify({jsonrpc: '2.0', id: req.id, result: 1}));
      if (req.method === 'signatureSubscribe') ws.send(JSON.stringify({jsonrpc: '2.0', method: 'signatureNotification', params: {subscription: 1, result: {context: {slot: 123}, value: {err: null}}}}));
    });
  });
  await page.clock.install({time: new Date('2026-11-11T00:00:00Z')});
  await page.route('https://pm-amm-devnet.vercel.app/api/faucet', route => route.fulfill({status: 429, json: {error: 'Faucet limit reached'}}));
  await page.route('https://api.devnet.solana.com/**', async route => {
    const {id, method, params} = route.request().postDataJSON();
    let result: unknown;
    if (method === 'getLatestBlockhash') result = {context: {slot: 123}, value: {blockhash: '11111111111111111111111111111111', lastValidBlockHeight: 1000}};
    else if (method === 'sendTransaction') result = '1'.repeat(64);
    else if (method === 'getSignatureStatuses') result = {context: {slot: 123}, value: [{slot: 123, confirmations: 1, err: null, confirmationStatus: 'confirmed'}]};
    else if (method === 'getMultipleAccounts') result = {context: {slot: 123}, value: params[0].map((a: string) => accounts[a] ?? null)};
    else if (method === 'getAccountInfo') result = {context: {slot: 123}, value: accounts[params[0]] ?? null};
    else if (method === 'getSignaturesForAddress') result = [{signature: catalog[params[0]].createdTx, slot: 123, err: null, memo: null, blockTime: 1794355200}];
    else if (method === 'getBalance') result = {context: {slot: 123}, value: 100000000};
    else if (method === 'getTokenAccountBalance' && !accounts[params[0]]) return route.fulfill({json: {jsonrpc: '2.0', id, error: {code: -32602, message: 'No token account'}}});
    else if (method === 'getTokenAccountBalance') {
      const raw = AccountLayout.decode(Buffer.from(accounts[params[0]].data[0], 'base64')).amount;
      result = {context: {slot: 123}, value: {amount: raw.toString(), decimals: 6, uiAmount: Number(raw) / 1e6, uiAmountString: String(Number(raw) / 1e6)}};
    } else return route.fulfill({json: {jsonrpc: '2.0', id, error: {code: -32000, message: 'Mock RPC unavailable'}}});
    return route.fulfill({json: {jsonrpc: '2.0', id, result}});
  });
  return {accounts, change: async () => Object.assign(accounts, await rpcAccounts(undefined, 5))};
}
