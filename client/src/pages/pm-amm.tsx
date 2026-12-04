import {useCallback, useEffect, useMemo, useRef, useState, type FC, type ReactNode} from 'react';
import {Link, useLocation} from 'react-router-dom';
import {ConnectionProvider, WalletProvider, useWallet, type ConnectionProviderProps} from '@solana/wallet-adapter-react';
import {PhantomWalletAdapter} from '@solana/wallet-adapter-phantom';
import {WalletModalProvider} from '@solana/wallet-adapter-react-ui';
import {AnchorProvider} from '@anchor-lang/core';
import {PmAmmClient, type MarketAccount, type SwapDirection} from '@pm-amm/sdk';
import {PublicKey} from '@solana/web3.js';
import {CloudRain, ArrowUpRight, CheckCircle2, RefreshCw, Wallet} from 'lucide-react';
import {useBurnerSession} from '@/lib/pm-burner/session';
import {WalletButton, WalletStatusProvider, useWalletStatus} from '@/components/wallet-button';
import {HedgeHelper} from '@/components/hedge-helper';
import {PmMarketList} from '@/components/pm-market-list';
import {ShareHedge} from '@/components/share-hedge';
import {catalog, listedMarkets, connection, evidence, explorer, loadBalances, loadMarkets, units, settledRedemptions, RPC} from '@/lib/pm-amm';
import {quote, rawAmount, marketState, positionValue, payout, quoteStateKey, PROGRAM, MINT} from '@shared/pm-amm/trading';
import {APP_TITLE} from '@/lib/site';
import {positionEyebrow, strikeShort, awaitingLabel, trustParagraph, missingDataNote, verifyLinkLabel, settlementSource, sourceQueryUrl} from '@shared/pm-amm/copy';
import {parseHedgeShare} from '@shared/pm-amm/share-link';
import {countdownLabel, plannedStatus} from '@shared/pm-amm/market-status';
import {plannedShortWindow} from '@shared/pm-amm/short-window';
import '@solana/wallet-adapter-react-ui/styles.css';
import './pm-amm.css';
import {PmActivity} from '@/components/pm-activity';
import {PmLeaderboard} from '@/components/pm-leaderboard';
const SafeConnection=ConnectionProvider as unknown as FC<ConnectionProviderProps & {children?:ReactNode}>;
const wallets=[new PhantomWalletAdapter()];
function PhantomProvider({children}:{children:ReactNode}) {
  const {reportError}=useWalletStatus();
  return <WalletProvider wallets={wallets} autoConnect={false} onError={reportError}><WalletModalProvider>{children}</WalletModalProvider></WalletProvider>;
}
export default function PmAmm() {
  useEffect(()=>{document.title=APP_TITLE;},[]);
  return <WalletStatusProvider><SafeConnection endpoint={RPC}><PhantomProvider><Trading /></PhantomProvider></SafeConnection></WalletStatusProvider>;
}
type Review={address:string;direction:SwapDirection;amount:number;q:ReturnType<typeof quote>;owner:string;stateKey:string};
function Trading() {
  const wallet=useWallet();
  const burner=useBurnerSession();
  const [walletMode,setWalletMode]=useState<'burner'|'phantom'>('burner');
  const [exported,setExported]=useState<string|null>(null),[resetReview,setResetReview]=useState(false);
  const burnerActive=walletMode==='burner';
  const phantomSdk=useMemo(()=>wallet.publicKey && wallet.signTransaction && wallet.signAllTransactions ? PmAmmClient.fromProvider(new AnchorProvider(connection,{publicKey:wallet.publicKey,signTransaction:wallet.signTransaction,signAllTransactions:wallet.signAllTransactions},{commitment:'confirmed'}),new PublicKey(PROGRAM),new PublicKey(MINT)):null,[wallet.publicKey,wallet.signTransaction,wallet.signAllTransactions]);
  const sdk=burnerActive&&burner.status==='ready'?burner.client:!burnerActive?phantomSdk:null;
  const owner=burnerActive?burner.publicKey:wallet.publicKey;
  const [markets,setMarkets]=useState<Record<string,MarketAccount>>({});
  const [balances,setBalances]=useState<Awaited<ReturnType<typeof loadBalances>>|null>(null);
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[review,setReview]=useState<Review|null>(null);
  const [amount,setAmount]=useState(''),[selected,setSelected]=useState(Object.keys(listedMarkets)[0]),[side,setSide]=useState<SwapDirection>('usdcToYes');
  const actionInFlight=useRef(false);
  const [pending,setPending]=useState<string|null>(null);
  const [storageError,setStorageError]=useState('');
  const [lastTx,setLastTx]=useState<Record<string,string>>({});
  const [sheetOpen,setSheetOpen]=useState(false);
  const location=useLocation(), positions=location.pathname.endsWith('/positions');
  const planned=useMemo(()=>plannedShortWindow(catalog),[]);
  const share=useMemo(()=>parseHedgeShare(location.search),[location.search]);
  const appliedShare=useRef('');
  const activeOwner=useRef(owner?.toBase58()); activeOwner.current=owner?.toBase58();
  const request=useRef(0);
  const refresh=useCallback(async()=> {
    const id=++request.current, address=owner?.toBase58();
    try {
      const next=await loadMarkets();
      const b=owner?await loadBalances(next,owner):null;
      if (id!==request.current || activeOwner.current!==address) return;
      setMarkets(next);setBalances(b);setError('');
    } catch(e) {if(id===request.current) {setMarkets({});setBalances(null);setError(message(e));}}
  },[owner]);
  useEffect(()=> {setReview(null);setBalances(null);setLastTx({});try{setPending(owner?localStorage.getItem('skyhedge-pm-pending:'+owner.toBase58()):null);setStorageError('');}catch{setPending(null);setStorageError('Browser storage is unavailable. Enable it to trade safely; wallet balance reads still work.');}void refresh();},[refresh]);
  useEffect(()=>{if(burnerActive&&burner.status==='ready')void refresh();},[burnerActive,burner.status,refresh]);
  useEffect(()=> {const timer=setInterval(()=>{if(!document.hidden)void refresh();},15000);return()=>clearInterval(timer);},[refresh]);
  const viewingPlanned=!!planned && selected===planned.id;
  const ticketSpec=catalog[selected]?.spec ?? (viewingPlanned?planned.spec:listedMarkets[Object.keys(listedMarkets)[0]].spec);
  const chain=markets[selected];
  async function perform(action:()=>Promise<string>,address:string) {
    if(!owner||actionInFlight.current)throw Error('A wallet action is already in progress');
    const ownerAddress=owner.toBase58(), key='skyhedge-pm-pending:'+ownerAddress;
    if(localStorage.getItem(key))throw Error('Check the previous transaction in wallet activity before trading again');
    actionInFlight.current=true;
    try {
      localStorage.setItem(key,JSON.stringify({market:address,at:new Date().toISOString()}));setPending(localStorage.getItem(key));
      const signature=await action();localStorage.removeItem(key);if(activeOwner.current===ownerAddress)setPending(null);return signature;
    }catch(e){if(/user rejected|user declined|approval.*rejected/i.test(message(e))){localStorage.removeItem(key);if(activeOwner.current===ownerAddress)setPending(null);}throw e;}finally{actionInFlight.current=false;}
  }
  const reviewTrade=(address=selected,direction=side,pay=amount)=> {
    if(busy||actionInFlight.current)return;
    setSelected(address);setSide(direction);setAmount(pay);setReview(null);
    try {const state=markets[address];if(!state)throw Error('Live market state unavailable');const raw=rawAmount(pay);if(!owner||!sdk)throw Error('Wait for demo wallet funding or connect Phantom to trade');setReview({address,direction,amount:raw,q:quote(state,direction,raw),owner:owner.toBase58(),stateKey:quoteStateKey(state)});setError('');setNotice('');}catch(e){setError(message(e));}
  };
  useEffect(()=>{
    if(!share||!listedMarkets[share.market])return;
    setSelected(share.market);setSide(share.side==='yes'?'usdcToYes':'usdcToNo');setAmount(share.budget);
  },[share]);
  useEffect(()=>{
    if(positions||!share)return;
    const key=`${share.market}:${share.side}:${share.budget}`;
    if(appliedShare.current===key||!listedMarkets[share.market]||!markets[share.market]||!owner||!sdk)return;
    appliedShare.current=key;
    reviewTrade(share.market,share.side==='yes'?'usdcToYes':'usdcToNo',share.budget);
  },[share,markets,owner,sdk,positions]);
  useEffect(()=>{if(review)document.getElementById('pm-review-title')?.focus();},[review]);
  async function send() {
    if(!review||!sdk||!owner||busy||actionInFlight.current)return;
    setBusy(true);setError('');setNotice('');
    try {
      if(activeOwner.current!==review.owner)throw Error('Wallet changed. Review again.');
      const latest=await loadMarkets(),state=latest[review.address];
      if(!state)throw Error('Market unavailable');
      const fresh=quote(state,review.direction,review.amount);
      setMarkets(latest);
      if(quoteStateKey(state)!==review.stateKey||fresh.out<review.q.minimum||fresh.fee!==review.q.fee) {
        setReview({...review,q:fresh,stateKey:quoteStateKey(state)});setNotice('The quote changed. Review the updated amounts and confirm again.');return;
      }
      if(activeOwner.current!==review.owner)throw Error('Wallet changed. Review again.');
      const signature=await perform(()=>sdk.send.swap(new PublicKey(review.address),review.direction,review.amount,review.q.minimum),review.address);
      if(activeOwner.current!==review.owner)return;
      setLastTx(t=>({...t,[review.address]:signature}));setReview(null);setNotice('Trade confirmed on devnet.');await refresh();if(burnerActive)await burner.refresh();
    }catch(e){setError(`${message(e)} If a transaction was sent, check your wallet history before trying again.`);setReview(null);}finally{setBusy(false);}
  }
  async function collect(address:string) {
    if(!sdk||!owner||busy||actionInFlight.current)return;setBusy(true);setError('');
    try {const ownerAtSend=owner.toBase58();const signature=await perform(()=>sdk.send.claimWinnings(new PublicKey(address)),address);if(activeOwner.current!==ownerAtSend)return;setLastTx(t=>({...t,[address]:signature}));setNotice('Collected on devnet.');await refresh();if(burnerActive)await burner.refresh();}catch(e){setError(`${message(e)} Check your wallet history before trying again.`);}finally{setBusy(false);}
  }
  const now=Math.floor(Date.now()/1000);
  const shortChip=viewingPlanned&&planned?plannedStatus(planned.spec.endTs,now):null;
  const openTicket=()=>setSheetOpen(true);
  useEffect(()=>{if(!sheetOpen)return;document.getElementById('pm-ticket')?.scrollIntoView({behavior:'auto',block:'start'});},[sheetOpen,selected]);
  let reviewReason='';
  if(!viewingPlanned){
    if(burnerActive&&(burner.status==='loading'||burner.status==='funding')) reviewReason='Setting up your Devnet wallet. Review opens when play-money funding finishes.';
    else if(burnerActive&&burner.error&&!sdk) reviewReason=burner.error;
    else if(!chain) reviewReason='Prices are still loading for this market. Refresh if this stays empty.';
    else if(marketState(chain).expired||chain.resolved) reviewReason='Trading has ended for this market.';
    else if(!amount.trim()) reviewReason='Enter an amount in mUSDC to review.';
    else {try{rawAmount(amount);if(!owner||!sdk)reviewReason='Wait for the Devnet wallet, or use Phantom.';}catch(e){reviewReason=message(e);}}
  }
  return <div className="pm-app"><header className="pm-header"><Link to="/" className="pm-brand"><CloudRain aria-hidden="true"/>SkyHedge</Link><Link className="pm-waitlist" to="/#waitlist">Join waitlist</Link><span className="pm-devnet">Devnet · play money</span><div className="pm-wallet-tabs"><button aria-pressed={burnerActive} disabled={busy} onClick={()=>{setWalletMode('burner');setReview(null);}}>Demo wallet</button><button aria-pressed={!burnerActive} disabled={busy} onClick={()=>{setWalletMode('phantom');setReview(null);setExported(null);}}>Use Phantom</button></div>{!burnerActive&&<WalletButton/>}</header>
    <main className="pm-main"><nav className="pm-nav" aria-label="Trading"><Link aria-current={!positions?'page':undefined} to="/app">Markets</Link><Link aria-current={positions?'page':undefined} to="/app/positions">Positions</Link><button onClick={()=>void refresh()} aria-label="Refresh markets"><RefreshCw size={16}/></button></nav>
    {balances&&<div className="pm-balance"><Wallet size={18}/><span>{units(balances.musdc)} mUSDC available</span>{owner&&<small title={owner.toBase58()}>{owner.toBase58().slice(0,4)}…{owner.toBase58().slice(-4)}</small>}</div>}
    {(burner.status==='funding'||burner.status==='loading')&&burnerActive&&<p role="status">Setting up your devnet wallet…</p>}
    {burner.error&&burnerActive&&<div className="pm-banner" role="alert"><p>{burner.error}</p>{burner.fundBlock==='unreachable'&&<button type="button" onClick={()=>burner.retryFunding()}>Try funding again</button>}{burner.fundBlock==='hour'&&<button type="button" onClick={()=>void burner.refresh()}>Check balance</button>}</div>}
    <details className="pm-wallet-panel"><summary>Wallet details</summary>{burnerActive&&<><p>mUSDC is Devnet play money for these markets. SKYT is a separate Devnet test token used in the phone app. This browser wallet is saved here. Clearing storage loses it unless you export the key.</p>{burner.balances&&burner.status==='ready'&&<p>{burner.balances.usdc.toLocaleString()} mUSDC · {burner.balances.sol.toLocaleString(undefined,{maximumFractionDigits:9})} devnet SOL</p>}<div className="pm-wallet-actions"><button disabled={busy||!burner.publicKey} onClick={()=>setExported(burner.exportKey())}>Export key</button><button disabled={busy||burner.status==='funding'} onClick={()=>setResetReview(true)}>New wallet</button></div>{exported&&<div><label htmlFor="burner-secret">Secret devnet key — anyone with this key can use this wallet</label><textarea id="burner-secret" readOnly value={exported}/><button onClick={()=>setExported(null)}>Hide key</button></div>}{resetReview&&<div role="alert"><p>Export first. Replacing this wallet removes this browser's access to its positions. A new wallet does not bypass faucet limits.</p><button disabled={busy} onClick={()=>{setExported(null);if(burner.reset())setResetReview(false);}}>Replace wallet</button><button onClick={()=>setResetReview(false)}>Keep wallet</button></div>}</>}</details>
    <div className="pm-title"><p className="pm-eyebrow">SKYHEDGE · DEVNET</p><h1>{positions?'Your weather positions':'Weather on your plans.'}</h1><p>For any person or business. Rain, snow, wind, heat and cold sit in one list. You review every hedge before it is sent.</p></div>
    {storageError&&<p role="alert" className="pm-error">{storageError}</p>}{pending&&owner&&<div className="pm-error"><p>A previous wallet action needs checking. Open your <a href={`https://explorer.solana.com/address/${owner.toBase58()}?cluster=devnet`} target="_blank" rel="noreferrer">devnet wallet activity</a> before trying again. Repeating an uncertain send can duplicate a trade.</p><button disabled={busy} onClick={()=>{try{localStorage.removeItem('skyhedge-pm-pending:'+owner.toBase58());setPending(null);}catch{setStorageError('Browser storage is unavailable; previous action still needs checking.');}}}>I checked activity; allow another action</button></div>}
    {error&&<p role="alert" className="pm-error">{error}</p>}{notice&&<p role="status" className="pm-notice">{notice}</p>}
    {positions ? <section aria-label="Positions" className="pm-grid">{!owner?<p>Connect a wallet to see your positions.</p>:!balances?<p>Position balances unavailable. Refresh to try again.</p>:Object.entries(catalog).map(([address,entry])=> {
      const state=markets[address],b=balances.positions[address];if(!state||!b||b.yes+b.no===0n)return null;
      const value=positionValue(state,Number(b.yes),Number(b.no)); const winning=payout(state,b.yes,b.no);
      return <article className="pm-card" key={address}><p className="pm-eyebrow">{positionEyebrow(entry.spec)}</p><h2>{entry.spec.city}</h2><p>{strikeShort(entry.spec)}</p><p>{entry.spec.start} – {entry.spec.end}</p><div className="pm-stats"><div><small>Yes shares</small><strong>{units(b.yes)}</strong></div><div><small>No shares</small><strong>{units(b.no)}</strong></div></div><p>{value.estimate?'Estimated current value':'Winning payout'} <strong>{units(value.raw)} mUSDC</strong></p><p>{state.resolved?'Settled':marketState(state).expired?awaitingLabel(entry.spec):'Trading open'}</p>{winning>0n&&<button className="pm-primary" disabled={busy} onClick={()=>void collect(address)}>Collect {units(winning)} mUSDC</button>}{lastTx[address]&&<a href={explorer(lastTx[address])} target="_blank" rel="noreferrer">View transaction ↗</a>}<Verification address={address}/></article>;
    })}{balances&&Object.values(balances.positions).every(b=>b.yes+b.no===0n)&&<p>No outcome tokens in this wallet yet. <Link to="/app">Browse markets →</Link></p>}</section>:
    <div className={`pm-workspace${sheetOpen?' pm-sheet-open':''}`}><PmMarketList entries={Object.entries(listedMarkets)} markets={markets} selected={selected} planned={planned} onSelect={id=>{setSelected(id);setReview(null);setNotice('');openTicket();}} verify={address=><Verification address={address}/>}/>
    <aside className="pm-ticket" id="pm-ticket"><button type="button" className="pm-sheet-close" onClick={()=>setSheetOpen(false)}>Close</button><p className="pm-eyebrow">MAKE YOUR CALL</p><h2>{ticketSpec.city}</h2><p data-testid="ticket-strike">{strikeShort(ticketSpec)}</p><p>{ticketSpec.start} – {ticketSpec.end}</p>
    {viewingPlanned&&planned?<section aria-label="Planned market"><p className={`pm-status pm-status-${shortChip?.kind}`}>{shortChip?.label}</p><p className="pm-countdown">{countdownLabel(planned.spec.endTs,now)}</p><p>{shortChip?.kind==='soon'?'This Devnet market is not created yet. Review and trading stay closed until the operator create succeeds. Nothing is sent from this screen.':'This window closed before the market was created on Devnet.'}</p></section>:review?<section aria-label="Review trade"><h3 id="pm-review-title" tabIndex={-1}>Review your trade</h3><p>{strikeShort(catalog[review.address].spec)} · {catalog[review.address].spec.start} – {catalog[review.address].spec.end} inclusive</p><dl><dt>You pay</dt><dd>{units(review.amount)} mUSDC</dd><dt>You get (estimate)</dt><dd>{units(review.q.out)} {review.direction==='usdcToYes'?'Yes':'No'} shares</dd><dt>Minimum received</dt><dd>{units(review.q.minimum)} shares</dd><dt>Fee (included)</dt><dd>{units(review.q.fee)} mUSDC</dd></dl><p>Each winning share pays 1 mUSDC. Minimum received allows 1% slippage. Solana network fees are additional.</p><ShareHedge market={review.address} side={review.direction==='usdcToYes'?'yes':'no'} budget={amount}/><button className="pm-primary" disabled={busy||!sdk} onClick={()=>void send()}>{busy?'Confirming…':'Confirm trade'}</button><button disabled={busy} onClick={()=>setReview(null)}>Back</button></section>:<><div className="pm-sides"><button aria-pressed={side==='usdcToYes'} onClick={()=>setSide('usdcToYes')}>Yes</button><button aria-pressed={side==='usdcToNo'} onClick={()=>setSide('usdcToNo')}>No</button></div><label htmlFor="pm-amount">Amount · mUSDC</label><input id="pm-amount" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="Enter amount"/><p>Each winning share pays 1 mUSDC. Prices move as people trade.</p><button className="pm-primary" disabled={busy||!!reviewReason} onClick={()=>reviewTrade()}>Review trade <ArrowUpRight size={18}/></button>{reviewReason&&<p className="pm-review-reason" role="status">{reviewReason}</p>}</>}<div className="pm-trust"><CheckCircle2 size={18}/><p>{trustParagraph(ticketSpec)}</p></div><p className="pm-small">{missingDataNote(ticketSpec)}</p>{!viewingPlanned&&lastTx[selected]&&<a href={explorer(lastTx[selected])} target="_blank" rel="noreferrer">View transaction ↗</a>}</aside></div>}
    {!positions&&<HedgeHelper catalog={listedMarkets} markets={markets} busy={busy} canReview={!!owner&&!!sdk} onReview={suggestion=>{
      const raw=BigInt(suggestion.q.amount),pay=`${raw/1000000n}.${String(raw%1000000n).padStart(6,'0')}`;
      reviewTrade(suggestion.address,suggestion.direction,pay);
    }}/>}
    {!positions&&<><PmActivity/><PmLeaderboard markets={markets}/></>}
    <footer className="pm-footer">SkyHedge · Devnet play money. mUSDC is the test dollar in these markets. SKYT is the test token in the phone app.</footer></main></div>;
}

function Verification({address}:{address:string}) {
  const entry=catalog[address], e=evidence.find(ev=>ev.market===address);
  return <details className="pm-verify"><summary>How to verify</summary>{e?<><p>Station {e.spec.station} · {e.spec.stationName}</p><ul>{e.evaluation.perDay.map(d=><li key={d.date}>{d.date}: {d.tenths/10} mm</li>)}</ul><p>Total {e.evaluation.totalTenths/10} mm · threshold ≥ {e.evaluation.thresholdTenths/10} mm · outcome {e.evaluation.outcome.toUpperCase()}</p><a href={e.url} target="_blank" rel="noreferrer">{verifyLinkLabel(e.spec)}</a>{e.resolveTx&&<a href={explorer(e.resolveTx)} target="_blank" rel="noreferrer">Resolution transaction ↗</a>}{settledRedemptions.filter(t=>t.label.includes(address)).map(t=><a key={t.signature} href={explorer(t.signature)} target="_blank" rel="noreferrer">{t.label.startsWith('creator-')?'Creator redemption':'Demo trader Collect'} transaction ↗</a>)}<p>Fetched {e.fetchedAt}</p><p className="pm-hash">SHA-256 {e.sha256}</p></>:<><p>Station {entry.spec.station} · {entry.spec.stationName}</p><p>{entry.spec.start} – {entry.spec.end}, inclusive.</p><p>Daily values, the outcome, and the resolution transaction appear here after settlement.</p><a href={sourceQueryUrl(entry.spec)} target="_blank" rel="noreferrer">{verifyLinkLabel(entry.spec)}</a></>}<p>{trustParagraph(e?.spec??entry.spec)}</p></details>;
}
function message(e:unknown) {return e instanceof Error?e.message:String(e);}
