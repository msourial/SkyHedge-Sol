import {useEffect,useState} from 'react';
import {catalog,connection} from '@/lib/pm-amm';
import {loadActivity,explorerAccount,statsUnits,type Activity} from '@shared/pm-amm/stats';
import {publicHistoryError} from '@shared/pm-amm/history-error';
import {rainFace} from '@shared/pm-amm/display-units';

export function PmActivity() {
  const [data,setData]=useState<Awaited<ReturnType<typeof loadActivity>>|null>(null);
  const [error,setError]=useState(''),[attempt,setAttempt]=useState(0);
  useEffect(()=> {
    let active=true;const controller=new AbortController();
    setData(null);setError('');
    const timer=setTimeout(()=>{active=false;controller.abort();setError('Stats history took too long. Retry to read devnet activity.');},20000);
    void loadActivity(connection,catalog,controller.signal).then(result=>{if(active)setData(result);}).catch(e=>{if(active)setError(publicHistoryError(e));}).finally(()=>clearTimeout(timer));
    return ()=>{active=false;controller.abort();clearTimeout(timer);};
  },[attempt]);
  function row(label:string,a:Activity,address:string) {
    const href=explorerAccount(address);
    return <tr key={label}><th scope="row">{label}</th>{[String(a.wallets.length),String(a.trades),statsUnits(a.volume),statsUnits(a.fee)].map((value,i)=><td key={i}><a href={href} target="_blank" rel="noreferrer">{value}</a></td>)}</tr>;
  }
  const shown=Object.entries(catalog).filter(([,e])=>!e.hidden&&!e.spec.historicalDemo);
  const total=shown.reduce<Activity>((sum,[address])=>{
    const rowActivity=data?.perMarket[address];
    if(!rowActivity)return sum;
    return {wallets:[...new Set([...sum.wallets,...rowActivity.wallets])],trades:sum.trades+rowActivity.trades,volume:sum.volume+rowActivity.volume,fee:sum.fee+rowActivity.fee};
  },{wallets:[],trades:0,volume:0n,fee:0n});
  return <section className="pm-activity" aria-label="Public market activity"><h2>Public market activity</h2><p>Finalized Devnet swaps on the markets listed above. SkyHedge operator and test wallets are excluded.</p>{!data&&!error&&<div className="pm-skeleton" aria-hidden="true"><span/><span/><span/></div>}{!data&&!error&&<p>Reading on-chain trade history…</p>}{error&&<p role="alert">Stats unavailable: {error}</p>}{data&&<><div className="pm-activity-scroll"><table><thead><tr><th>Market</th><th>Unique trader wallets</th><th>Trades</th><th>Volume (mUSDC)</th><th>Fees (mUSDC)</th></tr></thead><tbody>{row('All markets',total,shown[0]?.[0]??Object.keys(catalog)[0])}{shown.map(([address,e])=>row(`${e.spec.city} · ${rainFace(e.spec).label} · ${e.spec.start}`,data.perMarket[address]??{wallets:[],trades:0,volume:0n,fee:0n},address))}</tbody></table></div>{total.trades===0&&<p>No public swaps found after excluding SkyHedge wallets. All figures are zero.</p>}</>}<button onClick={()=>setAttempt(n=>n+1)}>{error?'Retry stats':'Refresh stats'}</button><p className="pm-small">Each figure opens that market on Solana Explorer. Completed examples and unlisted markets are not in this table.</p></section>;
}
