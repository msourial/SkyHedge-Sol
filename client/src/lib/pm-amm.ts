import {Connection, PublicKey} from '@solana/web3.js';
import {PmAmmClient, type MarketAccount} from '@pm-amm/sdk';
import {MINT, PROGRAM, PUBLIC_DEVNET_RPC} from '@shared/pm-amm/trading';
import {createRpcFetch, resolveBrowserRpc, subscriptionWs} from '@shared/pm-amm/rpc-fetch';
import {
  catalog,
  listedMarkets,
  evidence,
  explorer,
  units,
  loadMarkets as loadSharedMarkets,
  loadBalances as loadSharedBalances,
} from '@shared/pm-amm/client';
export {catalog, listedMarkets, evidence, explorer, units};
export type {CatalogEntry} from '@shared/pm-amm/client';
import run from '../../../docs/pm-amm-web/run.devnet.json';

const proxyEnabled = import.meta.env.VITE_RPC_PROXY === 'true';
export const RPC = resolveBrowserRpc({proxyEnabled, fallback: PUBLIC_DEVNET_RPC});
const wsEndpoint = subscriptionWs(RPC);
export const connection = new Connection(RPC,{
  commitment:'confirmed',
  disableRetryOnRateLimit:true,
  ...(wsEndpoint ? {wsEndpoint} : {}),
  fetch: createRpcFetch({proxyEnabled, proxyUrl: '/api/rpc', fallbackUrl: PUBLIC_DEVNET_RPC}),
});
export const readClient = PmAmmClient.readOnly(connection,new PublicKey(PROGRAM),new PublicKey(MINT));
/** Browser reads stay on this connection so the optional RPC proxy is used. */
export const loadMarkets = () => loadSharedMarkets(connection);
export const loadBalances = (states:Record<string,MarketAccount>,owner:PublicKey) => loadSharedBalances(states,owner,connection);
/** Share counts shown to two decimals. The raw token amount is unchanged. */
export const shareUnits = (raw:number|bigint) => (Number(raw)/1e6).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
export const settledRedemptions = run.transactions.filter(t=>t.label.startsWith('collect:')||t.label.startsWith('creator-winnings:'));
