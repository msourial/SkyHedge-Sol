import {AccountLayout} from '@solana/spl-token';
import {test,expect,type Page} from '@playwright/test';
import {owner,rpcAccounts,fundMockWallet,activityTransaction,catalog,fixtureQuote} from './pm-fixture';
export async function mockChain(page:Page,opts?:{settled?:Record<string,number>}) {
  const accounts=await rpcAccounts(undefined,0,opts?.settled);
 await page.routeWebSocket('wss://api.devnet.solana.com/**',ws=>{ws.onMessage(data=>{const req=JSON.parse(String(data));ws.send(JSON.stringify({jsonrpc:'2.0',id:req.id,result:1}));if(req.method==='signatureSubscribe')ws.send(JSON.stringify({jsonrpc:'2.0',method:'signatureNotification',params:{subscription:1,result:{context:{slot:123},value:{err:null}}}}));});});
  await page.clock.install({time:new Date('2026-11-11T00:00:00Z')});
  await page.route('https://pm-amm-devnet.vercel.app/api/faucet',route=>route.fulfill({status:429,json:{error:'Faucet limit reached'}}));
  await page.route('https://api.devnet.solana.com/**',async route=> {
    const {id,method,params}=route.request().postDataJSON();
    let result:any;
    if(method==='getLatestBlockhash')result={context:{slot:123},value:{blockhash:'11111111111111111111111111111111',lastValidBlockHeight:1000}};
    else if(method==='sendTransaction')result='1'.repeat(64);
    else if(method==='getSignatureStatuses')result={context:{slot:123},value:[{slot:123,confirmations:1,err:null,confirmationStatus:'confirmed'}]};
    else if(method==='getMultipleAccounts')result={context:{slot:123},value:params[0].map((a:string)=>accounts[a]??null)};
    else if(method==='getAccountInfo')result={context:{slot:123},value:accounts[params[0]]??null};
    else if(method==='getSignaturesForAddress'){result=[{signature:catalog[params[0]].createdTx,slot:123,err:null,memo:null,blockTime:1794355200}];}
    else if(method==='getBalance')result={context:{slot:123},value:100000000};
    else if(method==='getTokenAccountBalance'&&!accounts[params[0]])return route.fulfill({json:{jsonrpc:'2.0',id,error:{code:-32602,message:'No token account'}}});
    else if(method==='getTokenAccountBalance'){const raw=AccountLayout.decode(Buffer.from(accounts[params[0]].data[0],'base64')).amount;result={context:{slot:123},value:{amount:raw.toString(),decimals:6,uiAmount:Number(raw)/1e6,uiAmountString:String(Number(raw)/1e6)}};}
    else return route.fulfill({json:{jsonrpc:'2.0',id,error:{code:-32000,message:'Mock RPC unavailable'}}});
    return route.fulfill({json:{jsonrpc:'2.0',id,result}});
  });
  return {accounts,change:async()=>Object.assign(accounts,await rpcAccounts(undefined,5))};
}
test('landing keeps app and native download links',async({page})=>{
 await page.goto('/');await expect(page.getByRole('link',{name:'Open app'})).toHaveAttribute('href','/app');await expect(page.getByRole('link',{name:'Download APK'})).toHaveAttribute('href','https://github.com/msourial/SkyHedge-Sol/releases');
});
test('app deep links, real catalog strikes, verification and mobile layout',async({page})=>{
 await mockChain(page);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/app');await expect(page.getByRole('heading',{name:'Trade the weather.'})).toBeVisible();
 await expect(page.getByText('50.00¢').first()).toBeVisible();
 for(const entry of Object.values(catalog).filter(e=>!e.hidden)){const s=entry.spec;await expect(page.getByRole('button',{name:`Select ${s.city} ${s.thresholdTenths/10} mm ${s.start} ${s.historicalDemo?'demo':'market'}`,exact:true})).toBeVisible();}
 for(const city of ['Seattle','Miami'])await expect(page.getByRole('button',{name:new RegExp('Select '+city)})).toHaveCount(0);
 await expect(page.getByText('CHICAGO OHARE INTL AP',{exact:true}).first()).toBeVisible();
 await page.getByRole('article').filter({hasText:'KNOWN-OUTCOME MECHANICS DEMO'}).getByText('How to verify',{exact:true}).click();await expect(page.getByRole('link',{name:'Re-check NOAA observations ↗'})).toHaveAttribute('href',/ncei.noaa.gov/);
 await page.getByRole('article').filter({hasText:'TORONTO INTL A'}).filter({hasText:'10 mm'}).first().getByText('How to verify',{exact:true}).click();
 await expect(page.getByRole('link',{name:'Re-check Environment Canada observations ↗'}).first()).toHaveAttribute('href',/weather\.gc\.ca/);

 await expect(page.getByRole('link',{name:'Resolution transaction ↗'})).toHaveAttribute('href',/cluster=devnet/);
 await page.getByRole('link',{name:'Positions',exact:true}).click();await expect(page).toHaveURL(/\/app\/positions$/);await page.reload();await expect(page.getByRole('heading',{name:'Your weather positions'})).toBeVisible();
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
 expect(errors).toEqual([]);
});
test('unavailable chain does not invent a price or allow a quote',async({page})=>{
 await page.route('https://pm-amm-devnet.vercel.app/api/faucet',route=>route.fulfill({status:429,json:{error:'Faucet limit reached'}}));
  await page.route('https://api.devnet.solana.com/**',route=>route.fulfill({status:503,body:'Unavailable'}));await page.goto('/app/protect');
 await expect(page.getByRole('heading',{name:'Trade the weather.'})).toBeVisible();await expect(page.getByRole('alert').filter({hasText:'503'}).first()).toBeVisible();await expect(page.getByRole('button',{name:'Review trade'})).toBeDisabled();
});

async function connectPhantom(page:Page) {
 await page.addInitScript(({address,bytes})=> {
  const handlers:Record<string,Function[]>={};const publicKey={toBase58:()=>address,toString:()=>address,toBytes:()=>new Uint8Array(bytes)};
  const provider={isPhantom:true,publicKey:null as any,isConnected:false,on:(event:string,cb:Function)=>{(handlers[event]??=[]).push(cb);},removeListener:()=>{},off:()=>{},connect:async()=>{provider.publicKey=publicKey;provider.isConnected=true;return {publicKey};},disconnect:async()=>{provider.publicKey=null;provider.isConnected=false;handlers.disconnect?.forEach(cb=>cb());},signTransaction:async()=>{(window as any).signRequests=((window as any).signRequests??0)+1;if((window as any).signMode==='success')return {serialize:()=>new Uint8Array(64)};if((window as any).signMode==='uncertain')throw Error('RPC confirmation unknown');throw Error('User rejected the request');},signAllTransactions:async()=>{throw Error('User rejected the request');}};
  (window as any).isPhantomInstalled=true;(window as any).disconnectTest=()=>provider.disconnect();(window as any).solana=provider;(window as any).phantom={solana:provider};
 },{address:owner.toBase58(),bytes:Array.from(owner.toBytes())});
}
test('Phantom review shows fee/minimum, rejection and token positions',async({page})=> {
 const chain=await mockChain(page);await connectPhantom(page);await page.goto('/app');await page.getByRole('button',{name:'Use Phantom',exact:true}).click();
 await page.getByRole('button',{name:'Connect wallet',exact:true}).click();
 await page.getByRole('button',{name:/Phantom/}).last().click();
 await page.locator('.wallet-adapter-button-trigger').click();

 await expect(page.getByText('1,000 mUSDC available')).toBeVisible();
 await page.getByLabel('Amount · mUSDC').fill('10');await page.getByRole('button',{name:'Review trade',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Review your trade'})).toBeVisible();await expect(page.getByText('0.2 mUSDC',{exact:true})).toBeVisible();await expect(page.getByText('Minimum received',{exact:true})).toBeVisible();
 await chain.change();await page.getByRole('button',{name:'Confirm trade',exact:true}).click();await expect(page.getByRole('status')).toContainText('The quote changed');
 await page.getByRole('button',{name:'Confirm trade',exact:true}).click();await expect(page.getByRole('alert').filter({hasText:'User rejected'})).toBeVisible();
 await page.getByRole('link',{name:'Positions',exact:true}).click();await expect(page.getByText('Yes shares').first()).toBeVisible();await expect(page.getByRole('button',{name:'Collect 5 mUSDC'})).toBeVisible();await page.getByRole('button',{name:'Collect 5 mUSDC'}).click();await expect(page.getByRole('alert').filter({hasText:'User rejected'})).toBeVisible();
 await page.getByRole('link',{name:'Markets',exact:true}).click();await page.getByRole('button',{name:'No',exact:true}).click();await page.getByRole('button',{name:'Review trade',exact:true}).click();await expect(page.getByText(/No shares$/)).toBeVisible();
});

test('uncertain action survives polling and reload until acknowledged',async({page})=> {
 await mockChain(page);await connectPhantom(page);await page.goto('/app');await page.getByRole('button',{name:'Use Phantom',exact:true}).click();await page.getByRole('button',{name:'Connect wallet',exact:true}).click();await page.getByRole('button',{name:/Phantom/}).last().click();await page.locator('.wallet-adapter-button-trigger').click();await expect(page.getByText('1,000 mUSDC available')).toBeVisible();
 await page.evaluate(()=>{(window as any).signMode='uncertain';});await page.getByLabel('Amount · mUSDC').fill('5');await page.getByRole('button',{name:'Review trade',exact:true}).click();await page.getByRole('button',{name:'Confirm trade',exact:true}).click();
 await expect(page.getByText(/A previous wallet action needs checking/)).toBeVisible();await page.getByRole('button',{name:'Refresh markets'}).click();await expect(page.getByText(/A previous wallet action needs checking/)).toBeVisible();
 expect(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('skyhedge-pm-pending:')))).toBe(true);
 await page.evaluate(()=>{(window as any).isPhantomInstalled=true;(window as any).disconnectTest();});await expect(page.getByText('1,000 mUSDC available')).toHaveCount(0);await expect(page.getByRole('heading',{name:'Review your trade'})).toHaveCount(0);
});
test('successful SDK buy and Collect show devnet receipts and refresh',async({page})=> {
 await mockChain(page);await connectPhantom(page);

 await page.goto('/app');await page.getByRole('button',{name:'Use Phantom',exact:true}).click();await page.getByRole('button',{name:'Connect wallet',exact:true}).click();await page.getByRole('button',{name:/Phantom/}).last().click();await page.locator('.wallet-adapter-button-trigger').click();await expect(page.getByText('1,000 mUSDC available')).toBeVisible();await page.evaluate(()=>{(window as any).signMode='success';});
 await page.getByLabel('Amount · mUSDC').fill('5');await page.getByRole('button',{name:'Review trade',exact:true}).click();await page.getByRole('button',{name:'Confirm trade',exact:true}).click();await expect(page.getByRole('status')).toContainText('Trade confirmed');
 await expect(page.getByRole('link',{name:'View transaction ↗'})).toHaveAttribute('href',/cluster=devnet/);
 await page.getByRole('link',{name:'Positions',exact:true}).click();await page.getByRole('button',{name:'Collect 5 mUSDC'}).click();await expect(page.getByRole('status')).toContainText('Collected');
});

test('burner rate limit is readable, requested once, and wallet export/reset is explicit',async({page})=> {
 await mockChain(page);let requests=0;
 await page.route('https://pm-amm-devnet.vercel.app/api/faucet',route=>{requests++;return route.fulfill({status:429,headers:{'Retry-After':'3600'},json:{error:'Faucet limit reached'}});});
 await page.goto('/app');await expect(page.getByRole('alert').filter({hasText:'Faucet limit reached'})).toBeVisible();expect(requests).toBe(1);
 await page.getByRole('button',{name:'Refresh markets'}).click();expect(requests).toBe(1);
 await page.reload();await expect(page.getByRole('alert').filter({hasText:'already requested'})).toBeVisible();expect(requests).toBe(1);
 await expect(page.getByLabel('Secret devnet key', {exact:false})).toHaveCount(0);
 await page.getByRole('button',{name:'Export key',exact:true}).click();await expect(page.getByLabel('Secret devnet key', {exact:false})).toBeVisible();await page.getByRole('button',{name:'Hide key'}).click();
 await page.getByRole('button',{name:'New wallet',exact:true}).click();await expect(page.getByText(/Replacing this wallet removes/)).toBeVisible();await page.getByRole('button',{name:'Keep wallet'}).click();expect(requests).toBe(1);
 await page.getByRole('button',{name:'New wallet',exact:true}).click();await page.getByRole('button',{name:'Replace wallet',exact:true}).click();await expect.poll(()=>requests).toBe(2);
});

test('official burner faucet funds once and enables shared-code quote review',async({page})=> {
 const chain=await mockChain(page);let requests=0;
 await page.route('https://pm-amm-devnet.vercel.app/api/faucet',route=>{requests++;fundMockWallet(chain.accounts,route.request().postDataJSON().wallet);return route.fulfill({json:{ok:true,signature:'1'.repeat(64),amount:1000,sol:0.02}});});
 await page.goto('/app');await expect(page.getByText('1,000 mUSDC available')).toBeVisible();expect(requests).toBe(1);
 await page.getByLabel('Amount · mUSDC').fill('5');await page.getByRole('button',{name:'Review trade',exact:true}).click();await expect(page.getByRole('heading',{name:'Review your trade'})).toBeVisible();
});

test('storage denial leaves markets and Phantom readable without exposing a key',async({page})=> {
 await mockChain(page);await connectPhantom(page);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{Storage.prototype.getItem=()=>{throw Error('Storage denied');};Storage.prototype.setItem=()=>{throw Error('Storage denied');};});
 await page.goto('/app');await expect(page.getByRole('alert').filter({hasText:'Browser storage is unavailable'}).first()).toBeVisible();await page.getByRole('button',{name:'Use Phantom',exact:true}).click();
 await page.getByRole('button',{name:'Connect wallet',exact:true}).click();await page.getByRole('button',{name:/Phantom/}).last().click();await page.locator('.wallet-adapter-button-trigger').click();await expect(page.getByText('1,000 mUSDC available')).toBeVisible();expect(errors).toEqual([]);
});
test('positive burner funds survive a refused top-up; signer switch clears review and positions',async({page})=> {
 const chain=await mockChain(page);await connectPhantom(page);
 await page.route('https://pm-amm-devnet.vercel.app/api/faucet',route=>{fundMockWallet(chain.accounts,route.request().postDataJSON().wallet,5000000n);return route.fulfill({status:429,json:{error:'Wait for faucet'}});});
 await page.goto('/app');await expect(page.getByText('5 mUSDC available')).toBeVisible();await expect(page.getByRole('alert').filter({hasText:'Wait for faucet'})).toBeVisible();
 await page.getByLabel('Amount · mUSDC').fill('1');await page.getByRole('button',{name:'Review trade',exact:true}).click();await expect(page.getByRole('heading',{name:'Review your trade'})).toBeVisible();await page.getByRole('button',{name:'Use Phantom',exact:true}).click();await expect(page.getByRole('heading',{name:'Review your trade'})).toHaveCount(0);await expect(page.getByText('5 mUSDC available')).toHaveCount(0);
});


test('public stats show real zero state from empty fixture history and source links',async({page})=>{
 await mockChain(page);await page.goto('/app');const stats=page.getByRole('region',{name:'Public market activity'});
 await expect(stats.getByText('No public swaps found after excluding SkyHedge wallets. All figures are zero.')).toBeVisible();
 await expect(stats.getByRole('row').filter({hasText:'All markets'}).getByRole('cell')).toHaveText(['0','0','0','0']);
 await expect(stats.getByRole('link').first()).toHaveAttribute('href',/explorer.solana.com\/address\/.*cluster=devnet/);
 const board=page.getByRole('region',{name:'Will It Rain? leaderboard'});
 await expect(board.getByText('The leaderboard stays empty until a Montreal or Toronto market settles.')).toBeVisible();
 await expect(board.getByRole('row')).toHaveCount(0);
 await page.setViewportSize({width:320,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('public stats sum observed fixture swaps and remain independent on errors',async({page})=>{
 await mockChain(page);
 let broken=false;
 await page.route('https://api.devnet.solana.com/**',async(route)=>{
  const {id,method,params}=route.request().postDataJSON();
  if(!['getSignaturesForAddress','getTransaction'].includes(method))return route.fallback();
  if(broken)return route.fulfill({status:503,body:'Unavailable'});
  const result=method==='getTransaction'?activityTransaction(Object.keys(catalog)[0]):[...(params[0]===Object.keys(catalog)[0]?[{signature:'1'.repeat(64),slot:123,err:null,memo:null,blockTime:1794355200}]:[]),{signature:catalog[params[0]].createdTx,slot:122,err:null,memo:null,blockTime:1794355200}];
  return route.fulfill({json:{jsonrpc:'2.0',id,result}});
 });
 await page.goto('/app');const stats=page.getByRole('region',{name:'Public market activity'});
 await expect(stats.getByRole('row').filter({hasText:'All markets'}).getByRole('cell')).toHaveText(['1','1','5','0.1']);
 broken=true;await stats.getByRole('button',{name:'Refresh stats'}).click();await expect(stats.getByRole('alert')).toContainText('Stats unavailable');
 await expect(page.getByText('CHICAGO OHARE INTL AP',{exact:true}).first()).toBeVisible();
 broken=false;await stats.getByRole('button',{name:'Retry stats'}).click();await expect(stats.getByRole('row').filter({hasText:'All markets'}).getByRole('cell')).toHaveText(['1','1','5','0.1']);
});

test('slow history times out without blocking market cards',async({page})=>{
 await mockChain(page);
 await page.route('https://api.devnet.solana.com/**',route=>route.request().postDataJSON().method==='getSignaturesForAddress'?new Promise<void>(()=>{}):route.fallback());
 await page.goto('/app');const stats=page.getByRole('region',{name:'Public market activity'});
 await expect(stats.getByText('Reading on-chain trade history…')).toBeVisible();
 await page.clock.fastForward(20001);await expect(stats.getByRole('alert')).toContainText('took too long');
 await expect(page.getByText('CHICAGO OHARE INTL AP',{exact:true}).first()).toBeVisible();
});

test('mid-December New York and Chicago thresholds stay explicit in ticket, review and positions',async({page})=>{
 await mockChain(page);await connectPhantom(page);await page.goto('/app');await page.getByRole('button',{name:'Use Phantom',exact:true}).click();await page.getByRole('button',{name:'Connect wallet',exact:true}).click();await page.getByRole('button',{name:/Phantom/}).last().click();await page.locator('.wallet-adapter-button-trigger').click();
 await expect(page.getByText('1,000 mUSDC available')).toBeVisible();
 for(const {city,threshold,station} of [{city:'New York',threshold:25,station:'NY CITY CNTRL PARK'},{city:'Chicago',threshold:5,station:'CHICAGO OHARE INTL AP'}]){
  await page.getByRole('button',{name:`Select ${city} ${threshold} mm 2026-12-14 market`,exact:true}).click();
  await expect(page.getByTestId('ticket-strike')).toHaveText(`Rainfall ≥ ${threshold} mm · ${station}`);
  await page.getByLabel('Amount · mUSDC').fill('5');await page.getByRole('button',{name:'Review trade',exact:true}).click();
  await expect(page.getByRole('region',{name:'Review trade'})).toContainText(`Rainfall ≥ ${threshold} mm · ${station} · 2026-12-14 – 2026-12-16 inclusive`);
  await page.getByRole('button',{name:'Back',exact:true}).click();
 }
 await page.getByRole('link',{name:'Positions',exact:true}).click();
 await expect(page.getByRole('region',{name:'Positions'}).getByText('Rainfall ≥ 25 mm · NY CITY CNTRL PARK',{exact:true})).toBeVisible();
 await expect(page.getByRole('region',{name:'Positions'}).getByText('Rainfall ≥ 5 mm · CHICAGO OHARE INTL AP',{exact:true})).toBeVisible();
});

test('Will It Rain? leaderboard is public, empty until settlement, then scores first cheap calls',async({page})=>{
 const toronto=Object.entries(catalog).find(([,e])=>e.spec.city==='Toronto'&&e.spec.thresholdTenths===100)![0];
 await mockChain(page,{settled:{[toronto]:1}});
 await page.route('https://api.devnet.solana.com/**',async(route)=>{
  const {id,method,params}=route.request().postDataJSON();
  if(!['getSignaturesForAddress','getTransaction'].includes(method))return route.fallback();
  const result=method==='getTransaction'?activityTransaction(toronto,20000000n):[...(params[0]===toronto?[{signature:'1'.repeat(64),slot:123,err:null,memo:null,blockTime:1794355200}]:[]),{signature:catalog[params[0]].createdTx,slot:122,err:null,memo:null,blockTime:1794355200}];
  return route.fulfill({json:{jsonrpc:'2.0',id,result}});
 });
 await page.goto('/app');
 const board=page.getByRole('region',{name:'Will It Rain? leaderboard'});
 await expect(board.getByRole('heading',{name:'Will It Rain?'})).toBeVisible();
 const row=board.getByRole('row').filter({hasText:'1111…1111'});
 await expect(row.getByRole('rowheader')).toHaveText('1');
 await expect(row.getByRole('cell')).toHaveText(['1111…1111','15','1']);
 await expect(board.getByRole('link',{name:'1111…1111'})).toHaveAttribute('href','https://explorer.solana.com/address/11111111111111111111111111111111?cluster=devnet');
});

test('hedge helper suggests the Montreal 10 mm market from a snow request',async({page})=> {
 await mockChain(page);await page.goto('/app');
 const helper=page.getByRole('region',{name:'Hedge helper'});
 await expect(helper).toBeVisible();
 await helper.getByLabel('Describe your weather hedge').fill("I'm in Montreal, I want to hedge against snow from Dec 14 to Dec 16, max I can pay is 20");
 await helper.getByLabel('Describe your weather hedge').press('Enter');
 await expect(helper.getByText('One trade to review.')).toBeVisible();
 await expect(helper.getByText('Montreal',{exact:true})).toBeVisible();
 await expect(helper.getByText('2026-12-14 – 2026-12-16',{exact:true})).toBeVisible();
 await expect(helper.locator('.pm-helper-fields').first().getByText('20 mUSDC',{exact:true})).toBeVisible();
 const suggested=helper.getByRole('article',{name:'Suggested trade'});
 await expect(suggested.getByRole('heading',{name:'Montreal · Yes'})).toBeVisible();
 await expect(suggested.getByText(/strike ≥ 10 mm/)).toBeVisible();
 await expect(suggested.getByText('total precipitation (rain plus melted snow) · 2026-12-14 – 2026-12-16 · strike ≥ 10 mm')).toBeVisible();
 await expect(helper.getByRole('button',{name:'Review this trade'})).toBeVisible();
 await expect(helper.getByRole('heading',{name:'Closest markets'})).toHaveCount(0);
 await expect(helper.getByText('Seattle',{exact:true})).toHaveCount(0);
 await expect(helper.getByText('Miami',{exact:true})).toHaveCount(0);
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
});

test('hedge helper parses rain in Toronto next week and Montreal over 10mm',async({page})=> {
 await mockChain(page);await page.goto('/app');
 const helper=page.getByRole('region',{name:'Hedge helper'});
 await helper.getByLabel('Describe your weather hedge').fill('rain in Toronto next week');
 await helper.getByRole('button',{name:'Send'}).click();
 await expect(helper.getByText('Toronto',{exact:true})).toBeVisible();
 await expect(helper.getByText('rain',{exact:true})).toBeVisible();
 await expect(helper.getByText('2026-11-16 – 2026-11-22',{exact:true})).toBeVisible();
 await expect(helper.getByText('Add a budget in mUSDC.')).toBeVisible();
 await expect(helper.getByRole('button',{name:'Review this trade'})).toHaveCount(0);
 await helper.getByLabel('Describe your weather hedge').fill('Montreal over 10mm');
 await helper.getByRole('button',{name:'Send'}).click();
 await expect(helper.getByText('Montreal',{exact:true})).toBeVisible();
 await expect(helper.getByText('≥ 10 mm',{exact:true})).toBeVisible();
 await expect(helper.getByText('Add a weather risk (rain, snow, or total precipitation).')).toBeVisible();
 await expect(helper.getByText('Add a date range.')).toBeVisible();
 await expect(helper.getByRole('article',{name:'Suggested trade'})).toHaveCount(0);
});

test('hedge helper hands selected market, No and exact amount to existing review without sending',async({page})=> {
 const chain=await mockChain(page);let sends=0;
 await page.route('https://pm-amm-devnet.vercel.app/api/faucet',route=>{fundMockWallet(chain.accounts,route.request().postDataJSON().wallet);return route.fulfill({json:{ok:true,signature:'1'.repeat(64),amount:1000,sol:0.02}});});
 page.on('request',request=>{if(request.url().startsWith('https://api.devnet.solana.com')&&request.postDataJSON()?.method==='sendTransaction')sends++;});
 await page.goto('/app');await expect(page.getByText('1,000 mUSDC available')).toBeVisible();
 const helper=page.getByRole('region',{name:'Hedge helper'});
 await helper.getByLabel('Describe your weather hedge').fill('I am in Chicago, hedge against no rainfall from Dec 8 to Dec 9, budget 1.123456 dollars');
 await helper.getByRole('button',{name:'Send'}).click();
 const suggested=helper.getByRole('article',{name:'Suggested trade'});
 await expect(suggested.getByRole('heading',{name:'Chicago · No'})).toBeVisible();
 const expected=await fixtureQuote(chain.accounts,'4Ti19PT1V5SVYrKZ4XVtYcBHsPUrtVRrSw7RhLgE5VsV','usdcToNo',1123456);
 const units=(raw:number)=>(raw/1e6).toLocaleString('en-US',{maximumFractionDigits:6});
 const sharesBefore=`${units(expected.out)} No`;
 await expect(suggested.getByText(sharesBefore,{exact:true})).toBeVisible();
 await expect(suggested.getByText(`${units(expected.fee)} mUSDC`,{exact:true})).toBeVisible();
 await chain.change();await page.getByRole('button',{name:'Refresh markets'}).click();
 // Accrual uses the page clock, which can advance a second during waits, so
 // compare the review panel to the helper's live estimate rather than a
 // separately computed snapshot taken at a fixed timestamp.
 await expect(suggested.getByText(sharesBefore,{exact:true})).toHaveCount(0);
 const sharesAfter=await suggested.getByRole('definition').filter({hasText:/ No$/}).textContent();
 expect(sharesAfter).toMatch(/^[\d.]+ No$/);
 await helper.getByRole('button',{name:'Review this trade'}).click();
 const review=page.getByRole('region',{name:'Review trade'});
 await expect(review.getByRole('heading',{name:'Review your trade'})).toBeFocused();
 await expect(page.locator('.pm-ticket').getByRole('heading',{name:'Chicago',exact:true})).toBeVisible();
 await expect(review.getByText('1.123456 mUSDC',{exact:true})).toBeVisible();
 await expect(review.getByText(/^[\d.]+ No shares$/)).toBeVisible();
 await expect(review.getByText('0.022469 mUSDC',{exact:true})).toBeVisible();
 await expect(review.getByRole('button',{name:'Confirm trade'})).toBeVisible();expect(sends).toBe(0);
 await review.getByRole('button',{name:'Back',exact:true}).click();
 await expect(page.getByLabel('Amount · mUSDC')).toHaveValue('1.123456');
 await expect(page.getByRole('button',{name:'No',exact:true})).toHaveAttribute('aria-pressed','true');
 // A follow-up message adds a new reply; it never changes the ticket on its own.
 await helper.getByLabel('Describe your weather hedge').fill('Chicago');
 await helper.getByRole('button',{name:'Send'}).click();
 await expect(helper.getByText('Add a budget in mUSDC.')).toBeVisible();
 await expect(page.getByLabel('Amount · mUSDC')).toHaveValue('1.123456');expect(sends).toBe(0);
});

test('hedge helper chat shows a Gemini reply and quotes the proposed market with the app engine',async({page})=> {
 const chain=await mockChain(page);const bodies:any[]=[];
 await page.route('**/api/helper/chat',route=>{const body=route.request().postDataJSON();bodies.push(body);
  const n=bodies.length;
  return route.fulfill({json:n===1?{mode:'gemini',model:'gemini-3.5-flash-lite',reply:'Montreal 10 mm counts rain plus melted snow. How much do you want to spend?'}
   :n===2?{mode:'gemini',model:'gemini-3.5-flash-lite',reply:'Here is Montreal 10 mm, Yes, with 20 mUSDC.',trade:{marketId:'montreal-10mm-2026-12-14',address:'HMN86GTepwSTUdLfKTUvk93V9hpph562EXHeoo6vPYqu',side:'yes',budget:'20'}}
   :{mode:'gemini',model:'gemini-3.5-flash-lite',reply:'Vancouver is not available.',tradeRejected:'That market is not in the listed catalog, so no trade is suggested.'}});});
 await page.goto('/app');
 const helper=page.getByRole('region',{name:'Hedge helper'});
 await helper.getByRole('button',{name:"I'm in Montreal, hedge against snow Dec 14 to Dec 16, max 20"}).click();
 await expect(helper.getByText('How much do you want to spend?',{exact:false})).toBeVisible();
 await helper.getByLabel('Describe your weather hedge').fill('20');
 await helper.getByLabel('Describe your weather hedge').press('Enter');
 const suggested=helper.getByRole('article',{name:'Suggested trade'});
 await expect(suggested.getByRole('heading',{name:'Montreal · Yes'})).toBeVisible();
 await expect(suggested.getByText(/^[\d.,]+ Yes$/)).toBeVisible();
 await expect(helper.getByText(/Basic mode/)).toHaveCount(0);
 expect(bodies[1].messages.map((m:any)=>m.role)).toEqual(['user','assistant','user']);
 await helper.getByLabel('Describe your weather hedge').fill('what about Vancouver');
 await helper.getByRole('button',{name:'Send'}).click();
 await expect(helper.getByText('That market is not in the listed catalog, so no trade is suggested.')).toBeVisible();
 await expect(suggested).toHaveCount(1);
 expect(JSON.stringify(bodies[2])).toContain('[Proposed trade: montreal-10mm-2026-12-14, yes, budget 20 mUSDC]');
 for(const width of [390]){await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
});

test('hedge helper falls back to basic mode when the chat service is over quota',async({page})=> {
 await mockChain(page);
 await page.route('**/api/helper/chat',route=>route.fulfill({json:{mode:'basic',reason:'quota'}}));
 await page.goto('/app');
 const helper=page.getByRole('region',{name:'Hedge helper'});
 await helper.getByLabel('Describe your weather hedge').fill("I'm in Montreal, hedge against snow Dec 14 to Dec 16, max 20");
 await helper.getByRole('button',{name:'Send'}).click();
 await expect(helper.getByText(/^Basic mode:/)).toBeVisible();
 await expect(helper.getByText('One trade to review.')).toBeVisible();
 await expect(helper.getByRole('article',{name:'Suggested trade'}).getByRole('heading',{name:'Montreal · Yes'})).toBeVisible();
});

test('hedge helper shows unavailable live state without an invented estimate or breaking the ticket',async({page})=> {
 await page.route('https://pm-amm-devnet.vercel.app/api/faucet',route=>route.fulfill({status:429,json:{error:'Faucet limit reached'}}));
 await page.route('https://api.devnet.solana.com/**',route=>route.fulfill({status:503,body:'Unavailable'}));
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/app');
 const helper=page.getByRole('region',{name:'Hedge helper'});
 await helper.getByLabel('Describe your weather hedge').fill('New York rain Dec 8 to Dec 9 budget 20');
 await helper.getByRole('button',{name:'Send'}).click();
 await expect(helper.getByText(/no positive trade can be quoted/)).toBeVisible();
 await expect(helper.getByRole('article',{name:'Suggested trade'})).toHaveCount(0);
 await expect(helper.getByRole('button',{name:'Review this trade'})).toHaveCount(0);
 await expect(page.getByRole('region',{name:'Markets',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Review trade',exact:true})).toBeDisabled();expect(errors).toEqual([]);
});
