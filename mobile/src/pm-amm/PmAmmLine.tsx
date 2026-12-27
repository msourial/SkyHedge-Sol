import { useEffect, useRef, useState } from 'react';
import Constants from 'expo-constants';
import { AppState, Linking, RefreshControl, ScrollView, Share, Text, TextInput, View } from 'react-native';
import { PublicKey } from '@solana/web3.js';
import { Buffer } from 'buffer';
import type { MarketAccount } from '@pm-amm/sdk';
import { catalog, mobileListedMarkets, connection, loadMarkets, loadBalances, units } from '../../../shared/pm-amm/client.ts';
import { marketState, quote, rawAmount, RPC } from '../../../shared/pm-amm/trading.ts';
import { awaitingLabel, marketEyebrow } from '../../../shared/pm-amm/copy.ts';
import { verificationViewModel } from '../../../shared/pm-amm/verification.ts';
import { positionSummary } from '../../../shared/pm-amm/client.ts';
import { evidence } from '../../../shared/pm-amm/client.ts';
import { lineTokens as C } from '../../../shared/ui-tokens.ts';
import type { PerilId } from '../../../shared/ui-types.ts';
import { BuyDidNotLandError } from '../wallet-broadcast.ts';
import { TransactionFailedError } from '../buy-phase.ts';
import { authorizeDevnetWallet, signAndConfirmDevnetTransaction, type AuthorizedWallet } from '../wallet.ts';
import { loadWalletSession, saveWalletSession, clearWalletSession } from '../wallet-session-store.ts';
import { mergeWalletSession } from '../wallet-session.ts';
import { isWalletDecline, isWalletSessionDropped, WALLET_SESSION_DROPPED_MESSAGE } from '../covered.ts';
import { CityPill, Group, LineSheet, PerilTiles, Pill, PillSegmented, Row, ui } from '../line/primitives.tsx';
import { LinePressable } from '../line/pressable.tsx';
import { Section, MarketRow, marketStyles as ms } from '../line/MarketsLine.tsx';
import { protectStyles as s, LineClaimBar, TicketRow } from '../line/ProtectLine.tsx';
import { PayoffChart } from '../line/payout-graphics.tsx';
import { SignSheet, type SignReview } from '../line/SignSheet.tsx';
import { ScreenTransition } from '../liquid-glass.tsx';
import { AboutButton } from '../line/WelcomeScreen.tsx';
import { PerilAvatar } from '../line/PerilAvatar.tsx';
import { dayFromIso } from '../../../shared/ui-ladder.ts';
import { requestDevnetFunds } from '../../../shared/pm-amm/faucet.ts';
import { APP_BUILD } from '../version.ts';
import { createBuyReview, submitPmAmmBuy, submitPmAmmClaim, QuoteChangedError, reconcilePendingSend, type PendingMarker } from './transactions.ts';
import { chipColor, orderCities, premiumForPayout, presentMarket, statusTone, suggestAddress } from './catalog-view.ts';
import { budgetParam, parseShareLink, shareHedgeUrl, shareMessage } from './share-link.ts';
import { securePendingStore } from './pending-store.ts';
import { chance, money, musdc, pmTicket, pmWindowLabel, stationTitle } from './view.ts';
import { formatTrigger } from './display-units.ts';
import { windowHasEnded } from './open-window.ts';
import { SoonLadder } from './SoonLadder.tsx';
import { EventConverter } from './EventConverter.tsx';
import { formatEventDateRange } from './event-converter.ts';
import { loadSolPrice, type SolPrice } from './coingecko-client.ts';
import { formatSol, strikeSol, usdToSol } from '../../../shared/coingecko/convert.ts';
import { LOT_PAYOUT_RAW, PERIL_ORDER } from './demo-copy.ts';
import { sidePhrase, specPeril } from '../../../shared/pm-amm/peril.ts';
import { proposedFor } from '../../../shared/pm-amm/proposed-perils.ts';
import { HedgeHelper } from './HedgeHelper.tsx';
import type { HelperView } from './hedge-helper-view.ts';
import type { HedgeCatalog } from '../../../shared/pm-amm/hedge-helper.ts';

type Tab = 'catalog'|'protect'|'wallet';
type Balances = Awaited<ReturnType<typeof loadBalances>>;
const addresses = Object.keys(mobileListedMarkets);
const helperCatalog: HedgeCatalog = mobileListedMarkets;
export function PmAmmLine({tab,onTab,onAbout,navigationRevision}: {tab:string;navigationRevision?:number;onTab:(tab:Tab)=>void;onAbout:()=>void}) {
  const scrollRef=useRef<ScrollView>(null);
  useEffect(()=>{scrollRef.current?.scrollTo({y:0,animated:false});},[tab,navigationRevision]);
  const [states,setStates] = useState<Record<string,MarketAccount>>({});
  const [now,setNow] = useState(()=>Math.floor(Date.now()/1000));
  const [selected,setSelected] = useState(()=>suggestAddress(mobileListedMarkets, Math.floor(Date.now()/1000)));
  const [peril,setPeril] = useState<PerilId>('rain');
  const [side,setSide] = useState<'usdcToYes'|'usdcToNo'>('usdcToYes');
  const [amount,setAmount] = useState('');
  const [session,setSession] = useState<AuthorizedWallet|null>(null);
  const owner = useRef<string|null>(null);
  const [pending,setPending]=useState<PendingMarker|null>(null);
  const [pendingStatus,setPendingStatus]=useState<string|null>(null);
  const [balances,setBalances] = useState<Balances|null>(null);
  const [sheet,setSheet] = useState<'city'|'info'|null>(null);
  const [verify,setVerify] = useState<string|null>(null);
  const [error,setError] = useState<string|null>(null);
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [funding,setFunding] = useState<string|null>(null);
  const fundingRequest = useRef(0);
  const resetFunding = () => {fundingRequest.current++;setFunding(null);};
  const busyRef = useRef(false);
  const [review,setReview] = useState<{sign:SignReview;buy:ReturnType<typeof createBuyReview>}|null>(null);
  const [signature,setSignature] = useState<string|null>(null);
  const [solPrice,setSolPrice] = useState<SolPrice>(() => {
    const extra = Constants.expoConfig?.extra as { coingeckoProxyUrl?: string } | undefined;
    const url = typeof extra?.coingeckoProxyUrl === "string" ? extra.coingeckoProxyUrl.trim() : "";
    return url ? { status: "reading", solUsd: null } : { status: "missing", solUsd: null };
  });
  useEffect(() => {
    let active = true;
    const extra = Constants.expoConfig?.extra as { coingeckoProxyUrl?: string } | undefined;
    const url = typeof extra?.coingeckoProxyUrl === "string" ? extra.coingeckoProxyUrl : undefined;
    const run = () => { void loadSolPrice(url).then((next) => { if (active) setSolPrice(next); }); };
    run();
    const timer = setInterval(run, 60_000);
    return () => { active = false; clearInterval(timer); };
  }, []);
  const generation = useRef(0);
  const mounted = useRef(true);
  const spec = catalog[selected].spec, state = states[selected];
  const perilOf = (address: string) => specPeril(catalog[address].spec);
  const openFor = (city: string, id: PerilId) => addresses.filter(a => catalog[a].spec.city === city && perilOf(a) === id && !windowHasEnded(catalog[a].spec, now));
  const anyFor = (city: string, id: PerilId) => addresses.filter(a => catalog[a].spec.city === city && perilOf(a) === id);
  const listed = openFor(spec.city, peril);
  const showingChain = listed.length > 0 && perilOf(selected) === peril;
  const shown = formatTrigger(spec.city, perilOf(selected), spec.thresholdTenths / 10);
  const strike = (city: string, tenths: number, id: PerilId = perilOf(selected)) => formatTrigger(city, id, tenths / 10);
  const cities = orderCities(addresses.filter(a => !windowHasEnded(catalog[a].spec, now)).map(a => catalog[a].spec.city));
  const cityMarkets = showingChain ? listed : [];
  const chainReady = !loading || Object.keys(states).length > 0;
  const chips = Object.fromEntries(PERIL_ORDER.map((id) => {
    const rows = anyFor(spec.city, id);
    if (!rows.length) return [id, { status: "Soon", color: chipColor("soon") }];
    if (!chainReady) return [id, { status: "Reading", color: chipColor("closed") }];
    const live = rows.some((address) => presentMarket(catalog[address].spec, states[address], chainReady, now).tone === "live");
    return [id, { status: live ? "Live" : "Closed", color: chipColor(live ? "live" : "closed") }];
  })) as Partial<Record<PerilId, { status: string; color: string }>>;
  const pickPeril = (id: PerilId) => { setPeril(id); setReview(null); const next = openFor(spec.city, id)[0]; if (next) setSelected(next); };
  useEffect(() => {
    if (perilOf(selected) !== peril) {
      const next = openFor(spec.city, peril)[0];
      if (next) setSelected(next);
      return;
    }
    if (!windowHasEnded(catalog[selected].spec, now)) return;
    const next = openFor(catalog[selected].spec.city, peril)[0] ?? addresses.find(a => perilOf(a) === peril && !windowHasEnded(catalog[a].spec, now));
    if (next && next !== selected) setSelected(next);
  }, [selected, now, peril]);
  const windowKey = `${spec.start}|${spec.end}`;
  const expiryKeys = [...new Set(cityMarkets.map(a=>`${catalog[a].spec.start}|${catalog[a].spec.end}`))].sort((a,b)=>catalog[cityMarkets.find(id=>`${catalog[id].spec.start}|${catalog[id].spec.end}`===a)!].spec.endTs - catalog[cityMarkets.find(id=>`${catalog[id].spec.start}|${catalog[id].spec.end}`===b)!].spec.endTs);
  const ladder = cityMarkets.filter(a=>`${catalog[a].spec.start}|${catalog[a].spec.end}`===windowKey).sort((a,b)=>catalog[a].spec.thresholdTenths-catalog[b].spec.thresholdTenths);
  const face = presentMarket(spec, state, !loading || Object.keys(states).length>0, now);
  const lot = state && face.tradable ? premiumForPayout(state, side, now) : null;
  const perilName = peril==='wind'?'Wind':peril==='snow'?'Snow':peril==='heat'?'Heat':peril==='cold'?'Cold':'Rain';
  const refresh = async () => {
    const turn = ++generation.current, wallet = owner.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = (async () => {
      const markets = await loadMarkets();
      const funds = wallet ? await loadBalances(markets, new PublicKey(wallet)) : null;
      const marker = wallet ? await securePendingStore.get(wallet) : null;
      return {markets, funds, marker};
    })();
    void read.catch(()=>undefined);
    try {
      const next = await Promise.race([read, new Promise<never>((_, reject) => { timer = setTimeout(()=>reject(Error('Could not read Devnet. Try again.')), 20000); })]);
      if (mounted.current && turn===generation.current && wallet===owner.current) {setStates(next.markets);setBalances(next.funds);setPending(next.marker);setError(null);setNow(Math.floor(Date.now()/1000));}
    } catch (e) {if(mounted.current && turn===generation.current)setError(e instanceof Error?e.message:'Could not read Devnet. Try again.');}
    finally {if(timer)clearTimeout(timer); if(mounted.current && turn===generation.current)setLoading(false);}
  };
  useEffect(()=>{
    mounted.current=true;
    void loadWalletSession().then(saved=>{if(!mounted.current)return;owner.current=saved?.address??null;setSession(saved);void refresh();}).catch(()=>{void refresh();});
    const timer=setInterval(()=>{if(AppState.currentState==='active'&&!busyRef.current)void refresh();},15000);
    const clock=setInterval(()=>setNow(Math.floor(Date.now()/1000)),30000);
    const listener=AppState.addEventListener('change',v=>{if(v==='active'&&!busyRef.current)void refresh();});
    return ()=>{mounted.current=false;generation.current++;clearInterval(timer);clearInterval(clock);listener.remove();};
  },[]);
  const onTabRef=useRef(onTab); onTabRef.current=onTab;
  useEffect(()=>{
    const apply=(url:string|null)=>{
      if(!url)return;
      const parsed=parseShareLink(url, Object.keys(mobileListedMarkets));
      if(!parsed)return;
      setSelected(parsed.market);setPeril(perilOf(parsed.market));setReview(null);setAmount(parsed.budget??'');
      if(parsed.side)setSide(parsed.side==='no'?'usdcToNo':'usdcToYes');
      onTabRef.current('protect');
    };
    void Linking.getInitialURL().then(apply).catch(()=>{});
    const sub=Linking.addEventListener('url',({url})=>apply(url));
    return ()=>sub.remove();
  },[]);
  const connect = async () => {
    if(busyRef.current)return;
    try {const next=await authorizeDevnetWallet();resetFunding();owner.current=next.address;setSession(next);setBalances(null);setReview(null);await saveWalletSession(next);await refresh();}catch(e){setError(e instanceof Error?e.message:'Wallet connection did not complete.');}
  };
  const disconnect = () => {if(busyRef.current)return;resetFunding();owner.current=null;generation.current++;setSession(null);setBalances(null);setPending(null);setPendingStatus(null);setReview(null);void clearWalletSession();};
  const changeMarket = (a:string) => {setSelected(a);setPeril(perilOf(a));setReview(null);onTab('protect');};
  const pickExpiry = (key:string) => {
    const rows=cityMarkets.filter(a=>`${catalog[a].spec.start}|${catalog[a].spec.end}`===key).sort((a,b)=>catalog[a].spec.thresholdTenths-catalog[b].spec.thresholdTenths);
    if(rows[0]){setSelected(rows[0]);setReview(null);}
  };
  const share = async () => {
    const budget=budgetParam(amount);
    const url=shareHedgeUrl({market:selected,side:side==='usdcToNo'?'no':'yes',budget});
    const message=shareMessage({city:spec.city,kind:perilOf(selected)==='rain'&&spec.source==='eccc'?'precipitation':perilOf(selected),side:side==='usdcToNo'?'No':'Yes',trigger:shown.label,window:pmWindowLabel(spec),url,budget});
    try {await Share.share({message});} catch {/* The sheet can close without sharing. */}
  };
  /** Helper suggestions pre-fill the existing trade screen; the user still opens and approves the review. */
  const reviewSuggestion = (h:NonNullable<HelperView['suggestion']>) => {setSelected(h.value.address);setPeril(perilOf(h.value.address));setSide(h.value.direction);setAmount(h.amount);setReview(null);setError(null);onTab('protect');};
  let preview:SignReview|null=null,quoteError:string|null=null;
  if(state && amount)try {preview=pmTicket({owner:session?.address??'',market:selected,spec,state,direction:side,amountRaw:rawAmount(amount)});}catch(e){quoteError=e instanceof Error?e.message:'Enter an amount.';}
  let deal:{cost:string;payout:string}|null=null;
  if(state&&face.tradable&&amount&&preview){try{const raw=rawAmount(amount);deal={cost:musdc(raw),payout:musdc(quote(state,side,raw,now).out)};}catch{deal=null;}}
  else if(lot)deal={cost:musdc(lot.premiumRaw),payout:musdc(LOT_PAYOUT_RAW)};
  let multiple: string | null = lot?.multiple ?? null;
  if (state && face.tradable && amount && preview) {
    try {
      const raw = rawAmount(amount);
      const out = quote(state, side, raw, now).out;
      multiple = raw > 0 ? `${(out / raw).toFixed(2)}×` : null;
    } catch { multiple = null; }
  }
  let receiptSol = "—";
  if (solPrice.status === "ready") {
    try {
      const raw = amount && preview ? rawAmount(amount) : lot?.premiumRaw ?? null;
      receiptSol = raw == null ? "—" : formatSol(usdToSol(Number(raw) / 1e6, solPrice.solUsd));
    } catch { receiptSol = "—"; }
  } else if (solPrice.status === "reading") receiptSol = "Reading…";
  const marketStatus=state?marketState(state):null;
  const protectTone = !showingChain ? "soon" as const : !chainReady ? "closed" as const : face.tone === "live" ? "live" as const : "closed" as const;
  const protectStatus = !showingChain ? "Soon" : !chainReady ? "Reading" : face.tone === "live" ? "Live" : face.label;
  const canTrade=showingChain&&!!state&&!marketStatus?.expired&&!marketStatus?.resolved&&!pending;
  const openReview = () => {
    if(!session){void connect();return;}
    if(pending){onTab('wallet');return;}
    if(!state||!canTrade)return;
    const raw=amount?rawAmount(amount):lot?.premiumRaw;
    if(!raw)return;
    if(!amount&&lot)setAmount((lot.premiumRaw/1e6).toFixed(2));
    if(!balances){setError('Refresh your wallet balance before reviewing.');return;}
    if(balances.musdc<BigInt(raw)){setError('Not enough mUSDC. Open Wallet for Devnet funding help.');return;}
    setSignature(null);setError(null);
    try {
      const now=Math.floor(Date.now()/1000);
      const input={owner:session.address,market:selected,state,direction:side,amountRaw:raw,now};
      setReview({sign:pmTicket({...input,spec}),buy:createBuyReview(input)});
    } catch(e) {setError(e instanceof Error?e.message:'Refresh the quote before reviewing.');}
  };
  const sign = async (tx:Parameters<typeof submitPmAmmBuy>[0]['sign'] extends (tx:infer T)=>unknown?T:never) => {
    if(!session || owner.current!==session.address)throw Error('The active wallet changed. Reconnect before approving.');
    let current:AuthorizedWallet=session;
    const onWalletUpdate=(update:Partial<AuthorizedWallet>)=>{current=mergeWalletSession(current,update);if(mounted.current&&owner.current===current.address)setSession(current);void saveWalletSession(current).catch(()=>undefined);};
    return signAndConfirmDevnetTransaction({transactionBase64:Buffer.from(tx.serialize()).toString('base64'),wallet:session,rpcUrl:RPC,onSignature:setSignature,onWalletUpdate});
  };
  const collect = async (a:string) => {
    if(!session||busyRef.current)return;
    busyRef.current=true;setBusy(true);setError(null);
    try {await submitPmAmmClaim({connection,owner:new PublicKey(session.address),market:a,store:securePendingStore,sign,getOwner:()=>owner.current});await refresh();}
    catch(e){setError(e instanceof Error?e.message:'Collection did not complete. Check Wallet before trying again.');}
    finally{busyRef.current=false;setBusy(false);}
  };
  const verification = verify?verificationViewModel(catalog[verify].spec,evidence.find(e=>e.market===verify)):null;
  return <View style={{flex:1}}>
    <ScrollView ref={scrollRef} style={{flex:1}} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={loading} onRefresh={()=>{setLoading(true);void refresh();}} tintColor={C.glacier}/>} contentContainerStyle={{paddingHorizontal:16,paddingBottom:tab==='protect'?32:104,width:"100%",maxWidth:640,alignSelf:"center"}}><ScreenTransition transitionKey={tab}>
      {error?<Group style={{marginVertical:12}}><Row><Text accessibilityRole="alert" style={[ui.body,{flex:1}]}>{error}</Text><LinePressable onPress={()=>{void refresh();}} style={{minHeight:48,justifyContent:'center'}}><Text style={s.link}>Retry</Text></LinePressable></Row></Group>:null}
      {tab==='catalog'?<>
        <View style={s.head}><CityPill city={spec.city} onPress={()=>setSheet('city')}/><View style={{flexDirection:'row',alignItems:'center',gap:8}}><Pill devnet/><AboutButton onPress={onAbout}/></View></View>
        <View style={s.tiles}><PerilTiles value={peril} onChange={pickPeril} size="xs" chips={chips}/></View>
        {showingChain?<View style={ms.hero}>
          <View style={ms.heroHeader}><PerilAvatar peril={perilOf(selected)} size={44}/><View style={ms.rowMain}><Text numberOfLines={1} style={ms.cardTitle}>{perilName} in {spec.city}</Text><Text style={ms.label}>{pmWindowLabel(spec)}</Text></View><Pill devnet compact/></View>
          <Text style={[ms.label,ms.paysAt]}>Pays out at</Text><View style={ms.numeralLine}><Text style={ms.heroNumeral}>{shown.amount}</Text><Text style={ms.heroUnit}>{shown.more}</Text></View>
          <View style={ms.strikes}><Text style={ms.label}>Trigger</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={ms.strikeList}>{cityMarkets.map(a=><LinePressable key={a} accessibilityRole="radio" accessibilityState={{selected:a===selected}} onPress={()=>setSelected(a)} style={ms.strikeTarget}><View style={[ms.strike,a===selected&&ms.strikeOn]}><Text style={[ms.strikeText,a===selected&&ms.strikeTextOn]}>{strike(catalog[a].spec.city, catalog[a].spec.thresholdTenths).label} · {dayFromIso(catalog[a].spec.start)}</Text></View></LinePressable>)}</ScrollView></View>
          <View style={ms.stats}><View style={ms.stat}><Text style={ms.label}>Yes chance</Text><Text style={ms.statValue}>{state?chance(state):'—'}</Text></View><View style={ms.stat}><Text style={ms.label}>Status</Text><Text style={[ms.statValue,{fontSize:15,color:chipColor(statusTone(marketStatus?.resolved?'Settled':marketStatus?.expired?'Trading closed':state?'Trading open':'Reading Devnet…'))}]}>{marketStatus?.resolved?'Settled':marketStatus?.expired?'Trading closed':state?'Trading open':'Reading Devnet…'}</Text></View></View>
          <LinePressable onPress={()=>changeMarket(selected)} style={ms.cta}><Text style={ms.ctaText}>Cover {shown.label}</Text></LinePressable><Text style={ms.note}>Yes chance is the pool price, not a weather forecast.</Text>
        </View>:<><SoonLadder city={spec.city} peril={peril} solUsd={solPrice.solUsd}/><Text style={s.note}>Prices by CoinGecko.{solPrice.status==='offline'?' SOL price offline.':''}</Text></>}
        <HedgeHelper catalog={helperCatalog} markets={states} busy={busy} city={spec.city} onReview={reviewSuggestion}/>
        {showingChain?cities.map((city,i)=>{const rows=openFor(city, peril);return rows.length?<Section key={city} title={city} count={`${rows.length} markets`} index={i} enter={false}>{rows.map((a,j)=><MarketRow key={a} peril={perilOf(a)} title={`${perilName} ${perilOf(a)==='cold'?'≤':'≥'} ${strike(catalog[a].spec.city, catalog[a].spec.thresholdTenths, perilOf(a)).label}`} subline={`${catalog[a].spec.historicalDemo?'Historical demo · ':''}${stationTitle(catalog[a].spec.stationName)} · ${pmWindowLabel(catalog[a].spec)}`} action={states[a]?marketState(states[a]).resolved?'Settled':marketState(states[a]).expired?'Trading closed':`${chance(states[a])} Yes`:'Reading Devnet…'} divider={j>0} onPress={()=>changeMarket(a)}/>)}</Section>:null;}):null}
        {loading?<Text style={[ui.label,{marginTop:16}]}>Reading Devnet markets…</Text>:null}
      </>:null}
      {tab==='protect'?<>
        <View style={s.head}><CityPill city={spec.city} onPress={()=>setSheet('city')}/><View style={{flexDirection:'row',alignItems:'center',gap:8}}><View style={{height:28,borderRadius:999,paddingHorizontal:10,justifyContent:'center',backgroundColor:C.surface1}}><Text style={[ui.label,{fontFamily:'Inter_650',color:chipColor(protectTone)}]}>{protectStatus}</Text></View><Pill devnet/></View></View>
        <Text numberOfLines={1} style={s.sub}>{stationTitle((showingChain ? spec : proposedFor(spec.city, peril)[0] ?? spec).stationName)} · {pmWindowLabel(showingChain ? spec : proposedFor(spec.city, peril)[0] ?? spec)}</Text>
        <View style={s.tiles}><PerilTiles value={peril} onChange={pickPeril} size="xs" chips={chips}/></View>
        <View style={s.hero}>
          <View style={s.heroHead}><View style={{flex:1}}><Text style={ui.label}>{`Pays out ${sidePhrase(peril, side==='usdcToYes')}`}</Text><View style={s.numeralRow}>{showingChain?<><Text style={s.numeral}>{shown.amount}</Text><Text style={s.unit}>{side==='usdcToYes'?shown.more:shown.below}</Text></>:<Text style={ui.figure}>Opens soon on Devnet</Text>}</View></View><LinePressable accessibilityLabel="Settlement information" onPress={showingChain?()=>setVerify(selected):undefined} style={{minHeight:48,minWidth:48,alignItems:'center',justifyContent:'center'}}><View style={s.infoDot}><Text style={ui.figure}>i</Text></View></LinePressable></View>
          {showingChain?<>
            <Text style={s.caption}>{marketEyebrow(spec)}</Text>
            <PillSegmented items={[{value:'usdcToYes',label:'Yes'},{value:'usdcToNo',label:'No'}]} value={side} onChange={v=>{setSide(v);setReview(null);}}/>
            {preview?<PayoffChart diagram={preview.ticket.payoff} trigger={Number(shown.amount)} unit={shown.unit} peril={perilOf(selected)} highLabel="" reverse={side==='usdcToNo'}/>:<View style={{height:172,justifyContent:'center'}}><Text style={ui.body}>{marketStatus?.resolved?'Settled':marketStatus?.expired?awaitingLabel(spec):'Enter an amount to see your payout.'}</Text></View>}
            <View style={{flexDirection:'row',justifyContent:'space-between',gap:8,marginTop:6}}><Text style={[ui.figure,{fontSize:15}]}>{preview?`Pay ${musdc(rawAmount(amount))} · get ${preview.pmAmm?.shares} shares`:'Each winning share pays 1 mUSDC'}</Text></View>
          </>:<SoonLadder city={spec.city} peril={peril} solUsd={solPrice.solUsd}/>}
        </View>
        {showingChain?<>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={ms.strikeList}>{expiryKeys.map(key=>{const sample=catalog[cityMarkets.find(id=>`${catalog[id].spec.start}|${catalog[id].spec.end}`===key)!].spec;return <LinePressable key={key} accessibilityRole="radio" accessibilityState={{selected:key===windowKey}} onPress={()=>pickExpiry(key)} style={ms.strikeTarget}><View style={[ms.strike,key===windowKey&&ms.strikeOn]}><Text style={[ms.strikeText,key===windowKey&&ms.strikeTextOn]}>{pmWindowLabel(sample)}</Text></View></LinePressable>;})}</ScrollView>
          <Group style={s.chain}><View style={s.chainHead}>{['Trigger','Chance','Price / 100 mUSDC','Multiple'].map((label,i)=><Text key={label} style={[ui.label,{flex:i===0?1.25:1,textAlign:i===0?'left':'right'}]}>{label}</Text>)}</View>{ladder.map(a=>{
            const m=states[a],rowFace=presentMarket(catalog[a].spec,m,chainReady,now);const quoted=m&&rowFace.tradable?premiumForPayout(m,side,now):null;
            const sol=strikeSol(quoted?quoted.premiumRaw:null, solPrice.status==='ready'?solPrice.solUsd:null);
            const quiet={color:C.dryText};
            const rowNote=!chainReady||rowFace.label==='Live'?null:rowFace.label;
            const solLine=solPrice.status==='reading'?'Reading…':sol.cost==='—'?null:sol.cost.replace(/ SOL$/,'');
            return <LinePressable key={a} accessibilityRole="radio" accessibilityState={{selected:a===selected}} onPress={()=>setSelected(a)} style={[s.row,{minHeight:72},a===selected&&s.rowOn]}><View style={{flex:1.25}}><Text style={ui.figure}>{strike(catalog[a].spec.city, catalog[a].spec.thresholdTenths).label}</Text>{rowNote?<Text style={ui.label}>{rowNote}</Text>:null}</View><Text style={[ui.figure,{flex:1,textAlign:'right'},(!chainReady||!(m&&rowFace.tradable))&&quiet]}>{!chainReady?'Reading…':m&&rowFace.tradable?chance(m,side,now):'—'}</Text><View style={{flex:1,alignItems:'flex-end'}}><Text style={[ui.figure,(!chainReady||!quoted)&&quiet]}>{!chainReady?'Reading…':quoted?money(quoted.premiumRaw):'—'}</Text>{solLine?<Text style={[ui.label,solLine==='Reading…'&&quiet]}>{solLine}</Text>:null}</View><Text style={[ui.figure,{flex:1,textAlign:'right'},(!chainReady||!quoted)&&quiet]}>{!chainReady?'Reading…':quoted?.multiple??'—'}</Text>{a===selected?<View pointerEvents="none" style={s.innerRing}/>:null}</LinePressable>;
          })}</Group>
          <View style={s.sizeHead}><Text style={ui.label}>Amount, mUSDC</Text><LinePressable accessibilityRole="button" accessibilityLabel="Share this hedge" onPress={()=>{void share();}}><Text style={s.link}>Share</Text></LinePressable></View>
          <TextInput accessibilityLabel="Amount, mUSDC" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} placeholder="Enter amount" placeholderTextColor={C.dryText} style={[ui.figure,{minHeight:48,paddingHorizontal:16,borderRadius:16,backgroundColor:C.surface1}]}/>
          {quoteError?<Text accessibilityRole="alert" style={s.note}>{quoteError}</Text>:null}
          <Text style={[s.note,{marginTop:12}]}>Devnet · Prices by CoinGecko · mUSDC treated as $1</Text>
          <LinePressable onPress={()=>setVerify(selected)} style={s.textButton}><Text style={s.link}>Settlement information</Text></LinePressable>
        </>:null}
        {!showingChain?<Text style={s.note}>Devnet · Prices by CoinGecko · mUSDC treated as $1</Text>:null}
        <EventConverter city={spec.city} dateLabel={formatEventDateRange(showingChain?spec:(proposedFor(spec.city, peril)[0]??spec))} pricePer100Musdc={showingChain&&lot?lot.premiumRaw/1e6:null} solUsd={solPrice.solUsd} />
      </>:null}
      {tab==='wallet'?<>
        <View style={s.head}><Text style={[ui.section,{fontSize:28,fontFamily:'Inter_750'}]}>Wallet</Text><View style={{flexDirection:'row',gap:8,alignItems:'center'}}><Pill devnet/><AboutButton onPress={onAbout}/></View></View>
        <Text style={[ui.label,{marginBottom:8}]}>Build {APP_BUILD}</Text>
        <View style={s.hero}><Text style={ui.label}>Balance · mUSDC</Text><Text style={[ui.figure,{fontSize:36,lineHeight:44,marginVertical:12}]}>{session&&balances?money(balances.musdc):'—'}</Text>{session?<><Text selectable style={ui.label}>{session.address.slice(0,4)}…{session.address.slice(-4)}</Text><LinePressable onPress={disconnect} style={s.textButton}><Text style={s.link}>Disconnect</Text></LinePressable></>:<LinePressable onPress={()=>{void connect();}} style={ui.cta}><Text style={ui.ctaText}>Connect wallet</Text></LinePressable>}</View>
        {pending?<Group style={{marginTop:12}}><View style={{padding:16}}><Text style={ui.figure}>Check your last transaction</Text><Text style={[ui.body,{marginTop:8}]}>A previous send still needs checking. Another send from this wallet is paused to avoid buying twice.</Text>{pending.signature?<LinePressable style={s.textButton} onPress={()=>{void Linking.openURL(`https://explorer.solana.com/tx/${pending.signature}?cluster=devnet`);}}><Text style={s.link}>View transaction</Text></LinePressable>:<Text style={[ui.label,{marginTop:8}]}>Your wallet did not return a signature. Check its activity before trying again.</Text>}<LinePressable style={s.textButton} disabled={busy} onPress={()=>{if(session)void reconcilePendingSend({connection,owner:session.address,store:securePendingStore}).then(result=>{if(owner.current===session.address){setPending(result.marker);setPendingStatus(result.status);void refresh();}}).catch(e=>setError(e instanceof Error?e.message:'Could not check the transaction.'));}}><Text style={s.link}>Check transaction</Text></LinePressable>{pendingStatus?<Text style={ui.label}>{pendingStatus}</Text>:null}</View></Group>:pendingStatus?<Text style={s.note}>{pendingStatus==='finalized'?'Transaction confirmed.':pendingStatus==='failed'?'Transaction failed. You can review again.':pendingStatus==='expired'?'No transaction landed. You can review again.':pendingStatus}</Text>:null}
        <View style={{marginTop:28,marginBottom:10,marginHorizontal:4}}><Text style={ui.section}>Your covers</Text></View>
        <Group>{Object.keys(catalog).filter(a=>balances?.positions[a]&&(balances.positions[a].yes>0n||balances.positions[a].no>0n)).map((a,i)=>{
          const p=balances!.positions[a],m=states[a],summary=m?positionSummary(m,catalog[a].spec,p.yes,p.no,now):null;
          return <View key={a}><Row divider={i>0} height={72} onPress={()=>setVerify(a)}><PerilAvatar peril={perilOf(a)} size={36}/><View style={{flex:1}}><Text style={ui.figure}>{catalog[a].spec.city} · {strike(catalog[a].spec.city, catalog[a].spec.thresholdTenths, perilOf(a)).label}</Text><Text style={ui.label}>{units(p.yes)} Yes · {units(p.no)} No shares</Text><Text style={ui.label}>{summary?.status??'Reading Devnet…'}</Text></View><View style={{alignItems:'flex-end'}}>{summary?<Text style={ui.figure}>{musdc(summary.raw)}</Text>:null}<Text style={ui.label}>{summary?summary.estimate?'Estimate':'Winning payout':'—'}</Text></View></Row>{summary?.collectable?<LineClaimBar label={`Collect ${musdc(summary.payout)}`} busy={busy} onPress={()=>{void collect(a);}}/>:null}</View>;
        })}</Group>
        {session&&balances&&!Object.values(balances.positions).some(p=>p.yes>0n||p.no>0n)?<Text style={[s.note,{marginTop:16}]}>Your shares will appear here after buying.</Text>:null}
        {session?<LinePressable onPress={()=>{void refresh();}} style={s.textButton}><Text style={s.link}>Refresh wallet</Text></LinePressable>:null}
        <Group style={{marginTop:20}}><View style={{padding:16}}><Text style={ui.figure}>Devnet funding</Text><Text style={[ui.body,{marginTop:8}]}>Use test mUSDC for shares and Devnet SOL for fees. The official PREDICT faucet has limits; wait before retrying a refused request.</Text><LinePressable disabled={funding==='Asking the faucet…'} onPress={()=>{if(!session){void connect();return;}const wallet=session.address,id=++fundingRequest.current;setFunding('Asking the faucet…');void requestDevnetFunds(wallet).then(r=>{if(!mounted.current||id!==fundingRequest.current||owner.current!==wallet)return;setFunding(r.funded?`Faucet sent${r.usdc!=null?` ${r.usdc} mUSDC`:' test mUSDC'}${r.sol?` and ${r.sol} Devnet SOL`:''}.`:`${r.reason}${r.retryAfterSecs?` Try again in about ${Math.ceil(r.retryAfterSecs/60)} min.`:''}`);void refresh();}).catch(()=>{if(mounted.current&&id===fundingRequest.current&&owner.current===wallet)setFunding('Faucet unreachable. Check your connection and try again.');});}} style={s.textButton}><Text style={s.link}>{session?'Get Devnet mUSDC':'Connect wallet to get Devnet mUSDC'}</Text></LinePressable>{funding?<Text accessibilityLiveRegion="polite" style={ui.label}>{funding}</Text>:null}<LinePressable onPress={()=>{void Linking.openURL('https://faucet.solana.com/');}} style={s.textButton}><Text style={s.link}>Get Devnet SOL</Text></LinePressable></View></Group>
      </>:null}
    </ScreenTransition></ScrollView>
    {tab==='protect'?<View style={s.pay}>{showingChain&&face.tradable?(()=>{const figs=[['Cost',!chainReady?'Reading…':deal?deal.cost:'—'],['SOL',receiptSol],['Payout',deal?deal.payout:'—'],['Multiple',multiple??'—']] as const;return <Group style={{marginBottom:8}}>{[0,2].map(start=><View key={start} style={{flexDirection:'row',borderTopWidth:start?1:0,borderColor:'rgba(169,180,194,0.10)'}}>{figs.slice(start,start+2).map(([label,value],col)=><View key={label} accessible accessibilityLabel={label+' '+value} style={{flex:1,minWidth:0,paddingHorizontal:14,paddingVertical:8,borderLeftWidth:col?1:0,borderColor:'rgba(169,180,194,0.10)'}}><Text numberOfLines={1} style={ui.label}>{label}</Text><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[ui.figure,{marginTop:2},value==='—'&&{color:C.dryText}]}>{value}</Text></View>)}</View>)}</Group>;})():null}<LinePressable disabled={!showingChain||(!!session&&!pending&&(!canTrade||(!!amount&&!preview)||(!amount&&!lot)))} onPress={showingChain?openReview:undefined} style={[ui.cta,(!showingChain||(!!session&&!pending&&(!canTrade||(!!amount&&!preview)||(!amount&&!lot))))&&{backgroundColor:C.surface2}]}><Text style={ui.ctaText}>{!showingChain?'Opens soon on Devnet':!session?'Connect wallet':pending?'Check your last transaction':!face.tradable?face.label:`Protect ${shown.label}`}</Text></LinePressable></View>:null}
    {sheet==='city'?<LineSheet title="Choose city" onClose={()=>setSheet(null)}>{cities.map(city=><Row key={city} onPress={()=>{setSelected(suggestAddress(mobileListedMarkets,now,city,states));setSheet(null);}}><Text style={ui.figure}>{city}</Text></Row>)}</LineSheet>:null}
    {verification?<LineSheet title="Settlement information" onClose={()=>setVerify(null)}><Text style={ui.body}>{verification.trust}</Text><Group style={{marginTop:12}}>{[{label:'Source',value:verification.source},{label:'Station',value:stationTitle(verification.station)},{label:verification.stationIdLabel,value:verification.stationId},{label:'Window',value:verification.window},...verification.days.map(d=>({label:d.date,value:`${d.mm} ${verification.unit}`})),{label:'Total',value:verification.totalMm==null?'Not published':`${verification.totalMm} ${verification.unit}`},{label:'Threshold',value:formatTrigger(catalog[verify!].spec.city,specPeril(catalog[verify!].spec),verification.thresholdMm).label},{label:'Outcome',value:verification.outcome??'Awaiting settlement'}].map((r,i)=><TicketRow key={r.label} {...r} divider={i>0}/>)}</Group><Text selectable style={[ui.label,{marginTop:12}]}>Evidence SHA-256: {verification.sha256??'Not published'}</Text>{verification.resolutionUrl?<LinePressable onPress={()=>{void Linking.openURL(verification.resolutionUrl!);}} style={s.textButton}><Text style={s.link}>View resolution transaction</Text></LinePressable>:null}<LinePressable onPress={()=>{void Linking.openURL(verification.sourceUrl);}} style={s.textButton}><Text style={s.link}>{verification.verifyLabel}</Text></LinePressable><Text style={ui.body}>{verification.missingData}</Text></LineSheet>:null}
    {review?<SignSheet review={review.sign} signature={signature} onClose={()=>setReview(null)} onWallet={()=>onTab('wallet')} onMarkets={()=>onTab('catalog')} onApprove={async(_,onStep)=>{
      if(!session||busyRef.current)return {kind:'error',error:'other',message:'Connect the reviewed wallet before approving.'};
      busyRef.current=true;setBusy(true);
      try {const sig=await submitPmAmmBuy({connection,owner:new PublicKey(session.address),review:review.buy,store:securePendingStore,getOwner:()=>owner.current,sign:async tx=>{onStep('wallet');const result=await sign(tx);onStep('confirm');return result;}});setSignature(sig);await refresh();return {kind:'confirmed'};}
      catch(e){if(e instanceof QuoteChangedError){setReview(null);await refresh();setError('The quote changed. Check the updated shares and review again.');return {kind:'error',error:'other'};}if(e instanceof BuyDidNotLandError){setSignature(null);return {kind:'error',error:'other',message:e.message};}if(e instanceof TransactionFailedError&&e.confirmedFailure)return {kind:'error',error:'other',message:e.message};return {kind:'error',error:isWalletDecline(e instanceof Error?e.message:String(e))?'declined':'unconfirmed',message:isWalletSessionDropped(e instanceof Error?e.message:String(e))?WALLET_SESSION_DROPPED_MESSAGE:e instanceof Error?e.message:'Check Wallet before trying again.'};}
      finally{busyRef.current=false;setBusy(false);}
    }}/>:null}
  </View>;
}
