import {useCallback, useEffect, useMemo, useRef, useState, type FC, type ReactNode} from 'react';
import {Link, useLocation, useNavigate} from 'react-router-dom';
import {ConnectionProvider, WalletProvider, useWallet, type ConnectionProviderProps} from '@solana/wallet-adapter-react';
import {PhantomWalletAdapter} from '@solana/wallet-adapter-phantom';
import {WalletModalProvider} from '@solana/wallet-adapter-react-ui';
import {AnchorProvider} from '@anchor-lang/core';
import {PmAmmClient, type MarketAccount, type SwapDirection} from '@pm-amm/sdk';
import {PublicKey} from '@solana/web3.js';
import {RefreshCw, Wallet} from 'lucide-react';
import {useBurnerSession} from '@/lib/pm-burner/session';
import {WalletButton, WalletStatusProvider, useWalletStatus} from '@/components/wallet-button';
import {HedgeHelper} from '@/components/hedge-helper';
import {ShareHedge} from '@/components/share-hedge';
import {AppHome, type AppTab} from '@/components/app-home/app-home';
import {ReviewSheet, Shimmer, TweenText} from '@/components/app-home/motion';
import {placeName} from '@/components/app-home/present';
import {catalog, listedMarkets, connection, evidence, explorer, loadBalances, loadMarkets, shareUnits, units, settledRedemptions, RPC} from '@/lib/pm-amm';
import {subscriptionWs} from '@shared/pm-amm/rpc-fetch';
import {marketSelectName, rainFace} from '@shared/pm-amm/display-units';
import {quote, rawAmount, marketState, positionValue, payout, quoteStateKey, PROGRAM, MINT} from '@shared/pm-amm/trading';
import {APP_TITLE} from '@/lib/site';
import {positionEyebrow, awaitingLabel, trustParagraph, verifyLinkLabel, sourceQueryUrl, marketEyebrow} from '@shared/pm-amm/copy';
import {parseHedgeShare} from '@shared/pm-amm/share-link';
import {countdownLabel, plannedStatus, chainStatus} from '@shared/pm-amm/market-status';
import {suggestListedAddress} from '@shared/pm-amm/leaderboard';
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
  const wsEndpoint = subscriptionWs(RPC);
  return <WalletStatusProvider><SafeConnection endpoint={RPC} config={{commitment:'confirmed', ...(wsEndpoint ? {wsEndpoint} : {})}}><PhantomProvider><Trading /></PhantomProvider></SafeConnection></WalletStatusProvider>;
}
type Review={address:string;direction:SwapDirection;amount:number;q:ReturnType<typeof quote>;owner:string;stateKey:string};
function Trading() {
  const wallet=useWallet();
  const navigate=useNavigate();
  const burner=useBurnerSession();
  const [walletMode,setWalletMode]=useState<'burner'|'phantom'>('burner');
  const [exported,setExported]=useState<string|null>(null),[resetReview,setResetReview]=useState(false);
  const burnerActive=walletMode==='burner';
  const phantomSdk=useMemo(()=>wallet.publicKey && wallet.signTransaction && wallet.signAllTransactions ? PmAmmClient.fromProvider(new AnchorProvider(connection,{publicKey:wallet.publicKey,signTransaction:wallet.signTransaction,signAllTransactions:wallet.signAllTransactions},{commitment:'confirmed'}),new PublicKey(PROGRAM),new PublicKey(MINT)):null,[wallet.publicKey,wallet.signTransaction,wallet.signAllTransactions]);
  const sdk=burnerActive&&burner.status==='ready'?burner.client:!burnerActive?phantomSdk:null;
  const owner=burnerActive?burner.publicKey:wallet.publicKey;
  const [markets,setMarkets]=useState<Record<string,MarketAccount>>({});
  const [balances,setBalances]=useState<Awaited<ReturnType<typeof loadBalances>>|null>(null);
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[review,setReview]=useState<Review|null>(null),[celebrate,setCelebrate]=useState(false),[celebratePayout,setCelebratePayout]=useState('');
  const [amount,setAmount]=useState(''),[selected,setSelected]=useState(()=>suggestListedAddress(listedMarkets, Math.floor(Date.now()/1000))),[side,setSide]=useState<SwapDirection>('usdcToYes');
  const actionInFlight=useRef(false);
  const [pending,setPending]=useState<string|null>(null);
  const [storageError,setStorageError]=useState('');
  const [lastTx,setLastTx]=useState<Record<string,string>>({});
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
  const now=Math.floor(Date.now()/1000);
  const viewingPlanned=!!planned && selected===planned.id;
  const ticketSpec=catalog[selected]?.spec ?? (viewingPlanned?planned.spec:listedMarkets[suggestListedAddress(listedMarkets, now)].spec);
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
    try {const state=markets[address];if(!state)throw Error('Live market state unavailable');const raw=rawAmount(pay);if(!owner||!sdk)throw Error('Wait for demo wallet funding or connect Phantom to trade');setReview({address,direction,amount:raw,q:quote(state,direction,raw),owner:owner.toBase58(),stateKey:quoteStateKey(state)});setError('');setNotice('');navigate('/app/protect');}catch(e){setError(message(e));}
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
      setLastTx(t=>({...t,[review.address]:signature}));setCelebratePayout(`${shareUnits(review.q.out)} mUSDC`);setReview(null);setNotice('Trade confirmed on devnet.');setCelebrate(true);window.setTimeout(()=>setCelebrate(false), window.matchMedia('(prefers-reduced-motion: reduce)').matches?180:1700);await refresh();if(burnerActive)await burner.refresh();
    }catch(e){setError(`${message(e)} If a transaction was sent, check your wallet history before trying again.`);setReview(null);}finally{setBusy(false);}
  }
  async function collect(address:string) {
    if(!sdk||!owner||busy||actionInFlight.current)return;setBusy(true);setError('');
    try {const ownerAtSend=owner.toBase58();const signature=await perform(()=>sdk.send.claimWinnings(new PublicKey(address)),address);if(activeOwner.current!==ownerAtSend)return;setLastTx(t=>({...t,[address]:signature}));setNotice('Collected on devnet.');await refresh();if(burnerActive)await burner.refresh();}catch(e){setError(`${message(e)} Check your wallet history before trying again.`);}finally{setBusy(false);}
  }
  const plannedChip=planned?plannedStatus(planned.spec.endTs,now):null;
  const shortChip=viewingPlanned?plannedChip:null;
  const tab:AppTab=location.pathname.endsWith('/activity')?'activity':positions?'wallet':location.pathname.endsWith('/protect')?'protect':'markets';
  let reviewReason='';
  if(!viewingPlanned){
    if(burnerActive&&(burner.status==='loading'||burner.status==='funding')) reviewReason='Setting up your Devnet wallet. Review opens when play-money funding finishes.';
    else if(burnerActive&&burner.error&&!sdk) reviewReason=burner.error;
    else if(!chain) reviewReason='Prices are still loading for this market. Refresh if this stays empty.';
    else if(marketState(chain).expired||chain.resolved) reviewReason='Trading has ended for this market.';
    else if(!amount.trim()) reviewReason='Enter an amount in mUSDC to review.';
    else {try{rawAmount(amount);if(!owner||!sdk)reviewReason='Wait for the Devnet wallet, or use Phantom.';}catch(e){reviewReason=message(e);}}
  }
  const helper=<HedgeHelper catalog={listedMarkets} markets={markets} busy={busy} canReview={!!owner&&!!sdk} onReview={suggestion=>{
    const raw=BigInt(suggestion.q.amount),pay=`${raw/1000000n}.${String(raw%1000000n).padStart(6,'0')}`;
    reviewTrade(suggestion.address,suggestion.direction,pay);
  }}/>;
  const demos=Object.entries(catalog).filter(([,entry])=>entry.spec.historicalDemo&&!entry.hidden);
  return <AppHome
    tab={tab}
    entries={Object.entries(listedMarkets)}
    markets={markets}
    loaded={Object.keys(markets).length>0||!!error}
    selected={selected}
    side={side}
    amount={amount}
    now={now}
    busy={busy}
    reason={reviewReason}
    onPick={id=>{setSelected(id);setReview(null);setNotice('');}}
    onOpen={id=>{setSelected(id);setReview(null);setNotice('');navigate('/app/protect');}}
    onSide={setSide}
    onAmount={setAmount}
    onReview={()=>reviewTrade()}
    openCovers={balances?Object.values(balances.positions).filter(b=>b.yes+b.no>0n).length:0}
    verify={address=><Verification address={address}/>}
    celebrate={celebrate}
    celebratePayout={celebratePayout}
    tools={<button type="button" className="appx-iconbtn" onClick={()=>void refresh()} aria-label="Refresh markets"><RefreshCw size={16}/></button>}
    balance={balances&&<div className="pm-balance"><Wallet size={18}/><span><TweenText text={`${units(balances.musdc)} mUSDC`} /> available</span>{owner&&<small title={owner.toBase58()}>{owner.toBase58().slice(0,4)}…{owner.toBase58().slice(-4)}</small>}</div>}
    alerts={<>
      {!burnerActive&&<WalletButton/>}
      {(burner.status==='funding'||burner.status==='loading')&&burnerActive&&<Shimmer label="Setting up your devnet wallet" />}
      {burner.error&&burnerActive&&<div className="pm-banner" role="alert"><p>{burner.error}</p>{burner.fundBlock==='unreachable'&&<button type="button" onClick={()=>burner.retryFunding()}>Try funding again</button>}{burner.fundBlock==='hour'&&<button type="button" onClick={()=>void burner.refresh()}>Check balance</button>}</div>}
      {storageError&&<p role="alert" className="pm-error">{storageError}</p>}
      {pending&&owner&&<div className="pm-error"><p>A previous wallet action needs checking. Open your <a href={`https://explorer.solana.com/address/${owner.toBase58()}?cluster=devnet`} target="_blank" rel="noreferrer">devnet wallet activity</a> before trying again. Repeating an uncertain send can duplicate a trade.</p><button disabled={busy} onClick={()=>{try{localStorage.removeItem('skyhedge-pm-pending:'+owner.toBase58());setPending(null);}catch{setStorageError('Browser storage is unavailable; previous action still needs checking.');}}}>I checked activity; allow another action</button></div>}
      {error&&<p role="alert" className="pm-error">{error}</p>}
      {notice&&<p role="status" className="pm-notice">{notice}</p>}
      {lastTx[selected]&&<a href={explorer(lastTx[selected])} target="_blank" rel="noreferrer">View transaction ↗</a>}
    </>}
    review={review?<ReviewSheet><h3 id="pm-review-title" tabIndex={-1}>Review your trade</h3><p>{appStrike(catalog[review.address].spec)} · {catalog[review.address].spec.start} – {catalog[review.address].spec.end} inclusive</p><dl><dt>You pay</dt><dd>{units(review.amount)} mUSDC</dd><dt>You get (estimate)</dt><dd>{shareUnits(review.q.out)} {review.direction==='usdcToYes'?'Yes':'No'} shares</dd><dt>Minimum received</dt><dd>{shareUnits(review.q.minimum)} shares</dd><dt>Fee (included)</dt><dd>{units(review.q.fee)} mUSDC</dd></dl><p>Each winning share pays 1 mUSDC. Minimum received allows 1% slippage. Solana network fees are additional.</p><ShareHedge market={review.address} side={review.direction==='usdcToYes'?'yes':'no'} budget={amount}/><button className="pm-primary" disabled={busy||!sdk} onClick={()=>void send()}>{busy?'Confirming…':'Confirm trade'}</button><button disabled={busy} onClick={()=>setReview(null)}>Back</button>{lastTx[review.address]&&<a href={explorer(lastTx[review.address])} target="_blank" rel="noreferrer">View transaction ↗</a>}</ReviewSheet>:null}
    helper={helper}
    walletTools={<><div className="appx-choice" role="group" aria-label="Wallet choice"><button type="button" aria-pressed={burnerActive} disabled={busy} onClick={()=>{setWalletMode('burner');setReview(null);}}>Demo wallet</button><button type="button" aria-pressed={!burnerActive} disabled={busy} onClick={()=>{setWalletMode('phantom');setReview(null);setExported(null);}}>Use Phantom</button></div><details className="pm-wallet-panel"><summary>Wallet details</summary>{burnerActive&&<><p>mUSDC is play money for these markets. This browser wallet is saved here. Clearing storage loses it unless you export the key.</p>{burner.balances&&burner.status==='ready'&&<p>{burner.balances.usdc.toLocaleString()} mUSDC · {burner.balances.sol.toLocaleString(undefined,{maximumFractionDigits:9})} devnet SOL</p>}<div className="pm-wallet-actions"><button disabled={busy||!burner.publicKey} onClick={()=>setExported(burner.exportKey())}>Export key</button><button disabled={busy||burner.status==='funding'} onClick={()=>setResetReview(true)}>New wallet</button></div>{exported&&<div><label htmlFor="burner-secret">Secret devnet key — anyone with this key can use this wallet</label><textarea id="burner-secret" readOnly value={exported}/><button onClick={()=>setExported(null)}>Hide key</button></div>}{resetReview&&<div role="alert"><p>Export first. Replacing this wallet removes this browser's access to its positions. A new wallet does not bypass faucet limits.</p><button disabled={busy} onClick={()=>{setExported(null);if(burner.reset())setResetReview(false);}}>Replace wallet</button><button onClick={()=>setResetReview(false)}>Keep wallet</button></div>}</>}</details></>}
    wallet={<section aria-label="Positions"><h1>Your weather positions</h1>{!owner?<p>Connect a wallet to see your positions.</p>:!balances?<p>Position balances unavailable. Refresh to try again.</p>:<>{Object.entries(catalog).map(([address,entry])=>{
      const state=markets[address],b=balances.positions[address];if(!state||!b||b.yes+b.no===0n)return null;
      const value=positionValue(state,Number(b.yes),Number(b.no)); const winning=payout(state,b.yes,b.no);
      return <article className="pm-card appx-card" key={address}><p className="pm-eyebrow">{positionEyebrow(entry.spec)}</p><h2>{entry.spec.city}</h2><p>{appStrike(entry.spec)}</p><p>{entry.spec.start} – {entry.spec.end}</p><div className="pm-stats"><div><small>Yes shares</small><strong>{shareUnits(b.yes)}</strong></div><div><small>No shares</small><strong>{shareUnits(b.no)}</strong></div></div><p>{value.estimate?'Estimated current value':'Winning payout'} <strong>{units(value.raw)} mUSDC</strong></p><p>{state.resolved?'Settled':marketState(state).expired?awaitingLabel(entry.spec):'Trading open'}</p>{winning>0n&&<button className="pm-primary" disabled={busy} onClick={()=>void collect(address)}>Collect {units(winning)} mUSDC</button>}{lastTx[address]&&<a href={explorer(lastTx[address])} target="_blank" rel="noreferrer">View transaction ↗</a>}<Verification address={address}/></article>;
    })}{Object.values(balances.positions).every(b=>b.yes+b.no===0n)&&<p>No outcome tokens in this wallet yet. <Link to="/app">Browse markets →</Link></p>}</>}</section>}
    activity={<>
      {planned&&<article><div className="pm-card-top"><span className="pm-eyebrow">{marketEyebrow(planned.spec)} · SHORT WINDOW</span>{plannedChip&&<span className={`pm-status pm-status-${plannedChip.kind}`}>{plannedChip.label}</span>}</div><h2>{planned.spec.city}</h2><p>{planned.spec.stationName}</p><p className="pm-countdown">{countdownLabel(planned.spec.endTs,now)}</p><button type="button" aria-label={marketSelectName(planned.spec)} onClick={()=>{setSelected(planned.id);setReview(null);}}>View plan</button></article>}
      {viewingPlanned&&planned&&<section aria-label="Planned market"><p className={`pm-status pm-status-${shortChip?.kind}`}>{shortChip?.label}</p><p className="pm-countdown">{countdownLabel(planned.spec.endTs,now)}</p><p>{shortChip?.kind==='soon'?'This Devnet market is not created yet. Review and trading stay closed until the operator create succeeds. Nothing is sent from this screen.':'This window closed before the market was created on Devnet.'}</p></section>}
      {!!demos.length&&<section aria-label="Completed example"><h2>See a completed payout</h2><p>This settled market is an example of a finished hedge. It is not open for trading.</p>{demos.map(([address,entry])=>{
        const state=markets[address];let view:ReturnType<typeof marketState>|null=null;if(state){try{view=marketState(state,now);}catch{view=null;}}
        const chip=chainStatus(view);const winner=view?.winner==='yes'?'Yes won':view?.winner==='no'?'No won':null;
        return <article key={address}><div className="pm-card-top"><span className="pm-eyebrow">{marketEyebrow(entry.spec)}</span><span className={`pm-status pm-status-${chip.kind}`}>{chip.label}</span></div><h2>{entry.spec.city}</h2><p>{placeName(entry.spec.stationName)}</p><p>{appStrike(entry.spec)}</p><strong>{winner??'Settled'}</strong><button type="button" aria-label={marketSelectName(entry.spec,'demo')}>View result</button><Verification address={address}/></article>;
      })}</section>}
      <PmActivity/><PmLeaderboard markets={markets}/>
    </>}
  />;
}

function Verification({address}:{address:string}) {
  const entry=catalog[address], e=evidence.find(ev=>ev.market===address);
  return <details className="pm-verify"><summary>How to verify</summary>{e?<><p>Station {e.spec.station} · {e.spec.stationName}</p><ul>{e.evaluation.perDay.map(d=><li key={d.date}>{d.date}: {d.tenths/10} mm</li>)}</ul><p>Total {e.evaluation.totalTenths/10} mm · threshold ≥ {rainFace(e.spec).label} · outcome {e.evaluation.outcome.toUpperCase()}</p><a href={e.url} target="_blank" rel="noreferrer">{verifyLinkLabel(e.spec)}</a>{e.resolveTx&&<a href={explorer(e.resolveTx)} target="_blank" rel="noreferrer">Resolution transaction ↗</a>}{settledRedemptions.filter(t=>t.label.includes(address)).map(t=><a key={t.signature} href={explorer(t.signature)} target="_blank" rel="noreferrer">{t.label.startsWith('creator-')?'Creator redemption':'Demo trader Collect'} transaction ↗</a>)}<p>Fetched {e.fetchedAt}</p><p className="pm-hash">SHA-256 {e.sha256}</p></>:<><p>Station {entry.spec.station} · {entry.spec.stationName}</p><p>{entry.spec.start} – {entry.spec.end}, inclusive.</p><p>Daily values, the outcome, and the resolution transaction appear here after settlement.</p><a href={sourceQueryUrl(entry.spec)} target="_blank" rel="noreferrer">{verifyLinkLabel(entry.spec)}</a></>}<p>{trustParagraph(e?.spec??entry.spec)}</p></details>;
}
function appStrike(spec: {city: string; thresholdTenths: number; stationName: string}) {
  return `Rain ≥ ${rainFace(spec).label} · ${spec.stationName}`;
}
function message(e:unknown) {return e instanceof Error?e.message:String(e);}
