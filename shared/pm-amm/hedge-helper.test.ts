import {test} from 'node:test';
import assert from 'node:assert/strict';
import BN from 'bn.js';
import type {MarketAccount} from '@pm-amm/sdk';
import catalog from './markets.devnet.json';
import {parseHedgeRequest, suggestHedge, sizeHedge, type HedgeCatalog} from './hedge-helper';
import {quote, rawAmount} from './trading';
const now = new Date('2026-11-10T12:00:00Z'), seconds = now.getTime()/1000;
const fixed = (n: number) => new BN(BigInt(Math.round(n * 2**32)).toString()).shln(16);
const endTs = Date.parse('2026-12-13T00:00:00Z')/1000;
const state = {endTs:new BN(endTs),lastAccrualTs:new BN(seconds),lZero:fixed(400e6/0.3989422804014327/Math.sqrt(endTs-seconds)),reserveYes:fixed(400e6),reserveNo:fixed(400e6),resolved:false,winningSide:0} as MarketAccount;
const montreal: HedgeCatalog = {'fixture-montreal':{name:'fixture-total-precipitation',spec:{city:'Montréal',riskType:'total precipitation',start:'2026-12-14',end:'2026-12-16',thresholdTenths:100,endTs}}};
const prompt = "I'm in Montreal, I want to hedge against snow from Dec 14 to Dec 16, max I can pay is 20";

test('Montreal snow suggests only fixture catalog entry, Yes, with a real quote within 20', () => {
  const result = suggestHedge(prompt,montreal,{'fixture-montreal':state},now);
  assert.deepEqual(result.issues,[]);
  assert.equal(result.path,'deterministic');
  assert.equal(result.suggestion?.address,'fixture-montreal');
  assert.equal(result.suggestion?.direction,'usdcToYes');
  assert.equal(result.suggestion?.q.amount,rawAmount('20'));
  assert.deepEqual(result.suggestion?.q,quote(state,'usdcToYes',rawAmount('20'),seconds));
  assert.ok(result.suggestion!.q.amount <= 20e6);
  assert.match(result.suggestion!.reason,/rain plus melted snow/);
  assert.match(result.suggestion!.reason,/strike of ≥ 10 mm/);
});

const listed = Object.fromEntries(Object.entries(catalog).filter(([,e])=>!e.hidden)) as typeof catalog;
const byCityStrike = (city: string, tenths: number) => {
  const found = Object.entries(listed).find(([,e]) => e.spec.city===city && e.spec.thresholdTenths===tenths);
  assert.ok(found, `${city} ${tenths/10} mm`);
  return found[0];
};
const montreal10 = byCityStrike('Montreal',100), montreal5 = byCityStrike('Montreal',50);
const toronto10 = byCityStrike('Toronto',100);
const openStates = Object.fromEntries(Object.keys(listed).map(address => [address,state]));

test('current catalog suggests the real Montreal 10 mm market for snow', () => {
  const result = suggestHedge(prompt,catalog,openStates,now);
  assert.deepEqual(result.issues,[]);
  assert.equal(result.path,'deterministic');
  assert.equal(result.suggestion?.address,montreal10);
  assert.equal(result.suggestion?.direction,'usdcToYes');
  assert.equal(result.suggestion?.market.spec.city,'Montreal');
  assert.equal(result.suggestion?.market.spec.thresholdTenths,100);
  assert.match(result.suggestion!.reason,/rain plus melted snow/);
  assert.match(result.suggestion!.reason,/strike of ≥ 10 mm/);
  assert.ok(!result.closest.length);
  const withoutState = suggestHedge(prompt,catalog,{},now);
  assert.equal(withoutState.suggestion,undefined);
  assert.match(withoutState.message,/no positive trade/);
  assert.equal(withoutState.closest[0].address,montreal10);
  const demo = Object.fromEntries(Object.entries(catalog).filter(([,e])=>'historicalDemo' in e.spec && e.spec.historicalDemo));
  const demoResult = suggestHedge(prompt,demo,{},now);
  assert.equal(demoResult.suggestion,undefined);
  assert.match(demoResult.closest[0].status,/Not tradeable/);
});

test('parses rain in Toronto next week and Montreal over 10mm', () => {
  const torontoWeek = parseHedgeRequest('rain in Toronto next week',catalog,now);
  assert.equal(torontoWeek.request.location,'Toronto');
  assert.equal(torontoWeek.request.riskType,'rain');
  assert.equal(torontoWeek.request.startDate,'2026-11-16');
  assert.equal(torontoWeek.request.endDate,'2026-11-22');
  assert.equal(torontoWeek.request.thresholdTenths,undefined);
  assert.ok(torontoWeek.issues.includes('Add a budget in mUSDC.'));
  const montrealMm = parseHedgeRequest('Montreal over 10mm',catalog,now);
  assert.equal(montrealMm.request.location,'Montreal');
  assert.equal(montrealMm.request.thresholdTenths,100);
  assert.equal(montrealMm.request.riskType,undefined);
  assert.ok(montrealMm.issues.includes('Add a weather risk (rain, snow, or total precipitation).'));
  assert.ok(montrealMm.issues.includes('Add a date range.'));
  assert.ok(montrealMm.issues.includes('Add a budget in mUSDC.'));
  for (const wording of ['over 10 mm','above 10mm','at least 10 millimetres','>= 10 millimeters','≥ 10 mm','10mm']) {
    const parsed = parseHedgeRequest(`Montreal snow ${wording} from Dec 14 to Dec 16, budget 20`,catalog,now);
    assert.deepEqual(parsed.issues,[],wording);
    assert.equal(parsed.request.thresholdTenths,100,wording);
  }
});

test('named millimetre strikes pick the matching visible catalog market', () => {
  const result = suggestHedge('Montreal rain over 10mm from Dec 14 to Dec 16, budget 20',catalog,openStates,now);
  assert.equal(result.suggestion?.address,montreal10);
  assert.match(result.suggestion!.reason,/The strike matches your request/);
  const five = suggestHedge('Montreal snow over 5 mm from Dec 14 to Dec 16, budget 20',catalog,openStates,now);
  assert.equal(five.suggestion?.address,montreal5);
  const missing25 = suggestHedge('Montreal snow over 25 mm from Dec 14 to Dec 16, budget 20',catalog,openStates,now);
  assert.equal(missing25.suggestion,undefined);
  assert.match(missing25.message,/No exact match/);
  assert.equal(missing25.closest[0].market.spec.city,'Montreal');
  assert.equal(missing25.closest[0].market.spec.thresholdTenths,100);
  assert.match(missing25.closest[0].differences.join(' '),/Different strike: ≥ 10 mm/);
  const torontoRain = suggestHedge('rain in Toronto from Dec 14 to Dec 16, budget 20',catalog,openStates,now);
  assert.equal(torontoRain.suggestion?.address,toronto10);
  const nextWeek = suggestHedge('rain in Toronto next week, budget 20',catalog,openStates,now);
  assert.equal(nextWeek.suggestion,undefined);
  assert.match(nextWeek.message,/No exact match/);
  assert.equal(nextWeek.closest[0].address,toronto10);
  assert.match(nextWeek.closest[0].differences.join(' '),/Observation dates do not overlap/);
  for (const entry of [...missing25.closest,...nextWeek.closest,result.suggestion!]) {
    assert.ok(entry.address in listed);
    assert.ok(!catalog[entry.address].hidden);
  }
  const hidden = Object.values(catalog).filter(e=>e.hidden);
  assert.ok(hidden.length);
  assert.ok(hidden.every(e=>missing25.closest.every(c=>c.market.name!==e.name)));
});

test('location, risk, named/ISO dates and budget wording variants', () => {
  for (const city of ['I am located in Montreal','I’m in Montréal','I am in Montreal']) {
    for (const risk of ['snow','total precipitation','rain plus melted snow','rain']) {
      for (const budget of ['the maximum I can pay is 20','max loss 20','premium 20','budget: $20','the most I can pay is 20','budget 20.','budget 20,']) {
        const parsed = parseHedgeRequest(`${city}, hedge against ${risk} from Dec 14 to Dec 16, ${budget} mUSDC`,montreal,now);
        assert.deepEqual(parsed.issues,[],JSON.stringify({city,risk,budget}));
        assert.equal(parsed.request.startDate,'2026-12-14');
        assert.equal(parsed.request.endDate,'2026-12-16');
        assert.equal(parsed.request.maxPay,'20');
      }
    }
  }
  for (const dates of ['Dec 14–16','December 14 through December 16, 2026','2026-12-14 to 2026-12-16']) {
    const parsed = parseHedgeRequest(`Montreal snow ${dates} budget 1.123456 test dollars`,montreal,now);
    assert.deepEqual(parsed.issues,[]);assert.equal(parsed.request.startDate,'2026-12-14');assert.equal(parsed.request.endDate,'2026-12-16');
  }
  const week = parseHedgeRequest('Montreal snow from this week to this week, max loss 20 dollars',montreal,now);
  assert.deepEqual(week.issues,[]);assert.equal(week.request.startDate,'2026-11-09');assert.equal(week.request.endDate,'2026-11-15');
  const next = parseHedgeRequest('Montreal snow next week, max loss 20 dollars',montreal,now);
  assert.deepEqual(next.issues,[]);assert.equal(next.request.startDate,'2026-11-16');assert.equal(next.request.endDate,'2026-11-22');
});

test('incomplete, ambiguous and invalid requests never suggest', () => {
  for (const input of ['', 'Montreal snow', prompt.replace('20','-20'),prompt.replace('20','0'),prompt.replace('20','1.1234567'),prompt.replace('20','1e3'),prompt.replace('20','9,000'),prompt.replace('Dec 14','Feb 30'),prompt.replace('Dec 14','Dec 20'),prompt+' budget 30',prompt+' Toronto',prompt.replace('snow','rain and snow'),prompt+' or Dec 20 to Dec 22',prompt+' or this week',prompt+' or next week',prompt+' this week and next week',prompt+' or Dec 18',prompt+' or 2026-12-20 to 2026-12-22']) {
    const result = suggestHedge(input,montreal,{'fixture-montreal':state},now);
    assert.ok(result.issues.length,input);assert.equal(result.suggestion,undefined,input);
  }
  const unknown = suggestHedge(prompt.replace('Montreal','Ottawa'),montreal,{'fixture-montreal':state},now);
  assert.equal(unknown.request.location,'Ottawa');assert.equal(unknown.suggestion,undefined);
});

test('snow cannot match rain; compatible risks and overlap must be disclosed', () => {
  const rain: HedgeCatalog = {rain:{...montreal['fixture-montreal'],name:'RAIN:test',spec:{...montreal['fixture-montreal'].spec,riskType:'rain'}}};
  assert.equal(suggestHedge(prompt,rain,{rain:state},now).suggestion,undefined);
  assert.ok(suggestHedge(prompt.replace('snow','rain'),montreal,{'fixture-montreal':state},now).suggestion);
  const overlap = suggestHedge(prompt.replace('Dec 14','Dec 15'),montreal,{'fixture-montreal':state},now);
  assert.match(overlap.suggestion!.reason,/not the same window/);
  const disjoint = suggestHedge(prompt.replace('Dec 14 to Dec 16','Dec 20 to Dec 22'),montreal,{'fixture-montreal':state},now);
  assert.equal(disjoint.suggestion,undefined);
  const mixed = {...rain,...montreal};
  assert.equal(suggestHedge(prompt,mixed,{rain:state,'fixture-montreal':state},now).suggestion?.address,'fixture-montreal');
});

test('only explicit absence chooses No and the quote matches that side', () => {
  for (const wording of ['no snow',"it won't snow",'lack of snow','snow will not occur','no snowfall','without rainfall','rainfall will not occur']) {
    const result = suggestHedge(prompt.replace('snow',wording),montreal,{'fixture-montreal':state},now);
    assert.equal(result.suggestion?.direction,'usdcToNo',wording);
    assert.deepEqual(result.suggestion?.q,quote(state,'usdcToNo',20e6,seconds));
  }
});

test('missing state, settled, expired, demo, zero liquidity and too-small budget never fabricate quotes', () => {
  for (const states of [{},{'fixture-montreal':{...state,resolved:true,winningSide:1}},{'fixture-montreal':{...state,endTs:new BN(seconds)}},{'fixture-montreal':{...state,lZero:new BN(0)}}]) {
    const result = suggestHedge(prompt,montreal,states,now);
    assert.equal(result.suggestion,undefined);assert.match(result.message,/no positive trade/);
  }
  assert.equal(suggestHedge(prompt,montreal,{'fixture-montreal':state},new Date(endTs*1000)).suggestion,undefined);
  const demo = {demo:{...montreal['fixture-montreal'],spec:{...montreal['fixture-montreal'].spec,historicalDemo:true}}};
  assert.equal(suggestHedge(prompt,demo,{demo:state},now).suggestion,undefined);
  assert.equal(sizeHedge(state,'usdcToYes','0.000001',seconds),null);
  const empty = suggestHedge(prompt,{}, {},now);
  assert.equal(empty.suggestion,undefined);assert.deepEqual(empty.closest,[]);assert.match(empty.message,/No markets/);
});

test('integer and decimal budgets use gross input including real fees', () => {
  for (const budget of ['20','0.000002','1.123456','9007199254']) {
    const q = sizeHedge(state,'usdcToYes',budget,seconds);
    if (q) {
      assert.ok(q.amount <= rawAmount(budget));assert.deepEqual(q,quote(state,'usdcToYes',q.amount,seconds));
      assert.equal(q.fee,Math.floor(q.amount*0.02));
    } else assert.equal(budget,'0.000002');
  }
});

test('sizing reduces unsafe output to the largest successful raw amount', () => {
  const large = {...state,reserveYes:fixed(8e15),reserveNo:fixed(8e15),lZero:fixed(8e15/0.3989422804014327/Math.sqrt(endTs-seconds))};
  const limit = rawAmount('9007199254');
  assert.throws(() => quote(large,'usdcToYes',limit,seconds));
  const q = sizeHedge(large,'usdcToYes','9007199254',seconds)!;
  assert.ok(q.amount > 0 && q.amount < limit);
  assert.deepEqual(q,quote(large,'usdcToYes',q.amount,seconds));
  assert.throws(() => quote(large,'usdcToYes',q.amount+1,seconds));
});

test('PREC names and ECCC source count as total precipitation for snow requests', () => {
  const prec: HedgeCatalog = {prec:{name:'PREC:7025251:20261214-20261216:GE100:T1797120000',spec:{city:'Montreal',source:'eccc',start:'2026-12-14',end:'2026-12-16',thresholdTenths:100,endTs}}};
  const result = suggestHedge(prompt,prec,{prec:state},now);
  assert.equal(result.suggestion?.address,'prec');
  assert.match(result.suggestion!.reason,/rain plus melted snow/);
});
