import {useCallback, useEffect, useMemo, useState} from 'react';
import bs58 from 'bs58';
import {Keypair} from '@solana/web3.js';
import {getAssociatedTokenAddressSync, unpackAccount} from '@solana/spl-token';
import {connection} from '../pm-amm';
import {createBurnerClient, DEVNET, ensureFunded, exportBurner, loadOrCreateBurner, LOW, importBurner, type Balances} from './burner';
const STORAGE='skyhedge-pm-devnet-wallet';
/** Guarded lifecycle around the unmodified official kit; never retries funding automatically. */
export function useBurnerSession() {
  const [kp,setKp]=useState<Keypair|null>(null),[balances,setBalances]=useState<Balances|null>(null);
  const [status,setStatus]=useState<'loading'|'funding'|'ready'|'error'>('loading'),[error,setError]=useState('');
  const [fundBlock,setFundBlock]=useState<'hour'|'unreachable'|'other'|null>(null);
  const [nonce,setNonce]=useState(0);
  useEffect(()=>{try{setKp(loadOrCreateBurner(STORAGE));}catch{setStatus('error');setError('Browser storage is unavailable. Allow local storage or use Phantom.');}},[]);
  const publicKey=useMemo(()=>kp?.publicKey??null,[kp]);
  const client=useMemo(()=>kp?createBurnerClient(connection,kp):null,[kp]);
  const read=useCallback(async()=> {
    if(!publicKey)return null;
    // Distinguish an absent ATA from an RPC failure before kit's absent-account fallback.
    const ata=getAssociatedTokenAddressSync(DEVNET.usdcMint,publicKey);
    const [[info],lamports]=await Promise.all([connection.getMultipleAccountsInfo([ata]),connection.getBalance(publicKey)]);
    return {sol:lamports/1e9,usdc:info?Number(unpackAccount(ata,info).amount)/1e6:0};
  },[publicKey]);
  useEffect(()=> {
    if(!publicKey)return;let cancelled=false;
    setStatus('funding');setError('');setBalances(null);
    (async()=> {
      let b=await read();if(!b)return;
      if(b.sol<LOW.sol||b.usdc<LOW.usdc) {
        const key='skyhedge-pm-faucet:'+publicKey.toBase58(),previous=Number(localStorage.getItem(key));
        if(previous && Date.now()-previous<3600000) {
          if(!cancelled){setBalances(b);setFundBlock('hour');setStatus(b.sol>0&&b.usdc>0?'ready':'error');setError('The faucet was already requested for this wallet. It allows one request an hour. Use Phantom to trade now, or check the balance if funds arrived. No automatic retry will run.');}return;
        }
        const funded=await ensureFunded(connection,publicKey);b=await read();if(!b)return;
        const refusal=funded.fund&&!funded.fund.funded?funded.fund.reason:'';
        const unreachable=/unreachable/i.test(refusal);
        if(refusal && !unreachable) {try{localStorage.setItem(key,String(Date.now()));}catch{/* storage errors are reported by the caller */}}
        if(funded.fund&&!funded.fund.funded) {
          if(!cancelled){setBalances(b);setFundBlock(unreachable?'unreachable':'hour');setStatus(b.sol>0&&b.usdc>0?'ready':'error');setError(unreachable?`Devnet faucet: ${funded.fund.reason}. Check the connection and try funding again, or use Phantom.`:`Devnet faucet: ${funded.fund.reason}. Use Phantom to trade now, or try again after the limit resets. No automatic retry will run.`);}return;
        }
      }
      if(!cancelled){setBalances(b);setFundBlock(null);setStatus('ready');setError('');}
    })().catch(e=>{if(!cancelled){setStatus('error');setError(`Wallet setup unavailable: ${e instanceof Error?e.message:String(e)}. Refresh later or use Phantom.`);}});
    return()=>{cancelled=true;};
  },[publicKey,read,nonce]);
  useEffect(()=>{
    if(status!=='funding'&&status!=='loading')return;
    const timer=setTimeout(()=>{setFundBlock('unreachable');setStatus('error');setError('Wallet setup is taking too long. Try funding again, or use Phantom.');},12000);
    return()=>clearTimeout(timer);
  },[status,nonce]);
  const retryFunding=useCallback(()=>{
    if(publicKey){try{localStorage.removeItem('skyhedge-pm-faucet:'+publicKey.toBase58());}catch{/* reported below */}}
    setNonce(n=>n+1);
  },[publicKey]);
  const refresh=useCallback(async()=>{try{const b=await read();if(b)setBalances(b);}catch(e){setError(`Balance unavailable: ${e instanceof Error?e.message:String(e)}`);setBalances(null);}},[read]);
  return {publicKey,client,balances,status,error,fundBlock,refresh,retryFunding,exportKey:()=>{try{return exportBurner(STORAGE);}catch{setError('Cannot export: browser storage is unavailable. Keep this page open and restore storage access.');return null;}},reset:()=>{try{const next=importBurner(bs58.encode(Keypair.generate().secretKey),STORAGE);setKp(next);return true;}catch{setError('Cannot replace this wallet: browser storage is unavailable. Your previous wallet is still active.');return false;}}};
}
