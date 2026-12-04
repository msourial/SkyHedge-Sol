import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { MarketAccount, SwapDirection } from '@pm-amm/sdk';
import { CloudRain, Wind, Snowflake, Sun, Thermometer } from 'lucide-react';
import { marketState } from '@shared/pm-amm/trading';
import type { MarketSpec } from '@shared/pm-amm/spec';
import { countdown, money2, orderCities, placeName, pricePerHundred, wholeChance, windowLabel } from './present';
import './app-home.css';

type Entry = { spec: MarketSpec; name: string };
export type AppTab = 'markets' | 'protect' | 'wallet' | 'activity';
const ICONS = { rain: CloudRain, wind: Wind, snow: Snowflake, heat: Sun, cold: Thermometer } as const;
const PERILS = ['rain', 'wind', 'snow', 'heat', 'cold'] as const;
type Peril = (typeof PERILS)[number];

export function AppHome(props: {
  tab: AppTab;
  entries: [string, Entry][];
  markets: Record<string, MarketAccount>;
  loaded: boolean;
  selected: string;
  side: SwapDirection;
  amount: string;
  now: number;
  tools: ReactNode;
  review: ReactNode;
  reason: string;
  busy: boolean;
  balance: ReactNode;
  walletTools: ReactNode;
  alerts: ReactNode;
  helper: ReactNode;
  activity: ReactNode;
  wallet: ReactNode;
  onPick: (id: string) => void;
  onOpen: (id: string) => void;
  onSide: (side: SwapDirection) => void;
  onAmount: (value: string) => void;
  onReview: () => void;
  verify: (id: string) => ReactNode;
}) {
  const live = props.entries.filter(([, e]) => !e.spec.historicalDemo);
  const cities = useMemo(() => orderCities(live.map(([, e]) => e.spec.city)), [live]);
  const selected = live.find(([id]) => id === props.selected) ?? live[0];
  const city = selected?.[1].spec.city ?? cities[0];
  const [peril, setPeril] = useState<Peril>('rain');
  const inCity = live.filter(([, e]) => e.spec.city === city);
  const windows = [...new Map(inCity.map(([id, e]) => [`${e.spec.start}|${e.spec.end}`, id] as const)).entries()];
  const windowKey = selected ? `${selected[1].spec.start}|${selected[1].spec.end}` : '';
  const ladder = inCity.filter(([, e]) => `${e.spec.start}|${e.spec.end}` === windowKey).sort((a, b) => a[1].spec.thresholdTenths - b[1].spec.thresholdTenths);
  const spec = selected?.[1].spec;
  const state = selected ? props.markets[selected[0]] : undefined;
  const face = state ? marketState(state, props.now) : null;
  const tradable = !!face && !face.resolved && !face.expired;
  const lot = state && tradable ? pricePerHundred(state, props.side, props.now) : null;
  const tone = !props.loaded && !state ? 'closed' : !state ? 'closed' : face?.resolved || face?.expired ? 'closed' : 'live';
  const payText = props.amount && Number.isFinite(Number(props.amount)) ? `${Number(props.amount).toFixed(2)} mUSDC` : lot ? `${money2(lot.premiumRaw)} mUSDC` : '—';
  const dock = props.tab === 'protect' && peril === 'rain' && spec && !props.review ? <div className="appx-sticky"><p className="appx-kicker">Pay {payText} · payout 100.00 mUSDC if this side wins</p><button type="button" className="appx-cta" aria-label="Review trade" disabled={props.busy || !!props.reason} onClick={props.onReview}>Protect {spec.thresholdTenths / 10} mm</button>{props.reason && <p className="appx-note" role="status">{props.reason}</p>}</div> : null;
  return <div className="appx"><div className="appx-col">
    <header className="appx-top"><Link to="/" className="appx-brand"><CloudRain size={16} aria-hidden="true"/>SKYHEDGE</Link><span className="appx-dev">Devnet</span></header>{props.tools}
    <div className="appx-body">
      {props.alerts}{props.balance}
      {props.tab === 'markets' && <>
        <h1>{city}</h1>
        <div className="appx-row appx-cities" role="group" aria-label="City">{cities.map(name => <button type="button" key={name} className="appx-pill" aria-pressed={name === city} onClick={() => { const row = live.find(([, e]) => e.spec.city === name); if (row) props.onPick(row[0]); }}>{name}</button>)}</div>
        <Perils value={peril} onChange={setPeril} rainTone={tone}/>
        {peril !== 'rain' ? <Soon peril={peril} city={city} onRain={() => setPeril('rain')}/> : spec && <>
          <section className="appx-hero" aria-label="Selected market">
            <p className="appx-kicker">{spec.source === 'eccc' ? 'Precipitation' : 'Rain'} in {spec.city}</p>
            <p className="appx-kicker"><span>{placeName(spec.stationName)}</span> · {windowLabel(spec)}</p>
            <p className="appx-num">{spec.thresholdTenths / 10}<span className="appx-unit">mm or more</span></p>
            {tradable ? <p className="pm-status pm-status-live">Trading open</p> : <p className={`appx-status ${tone}`}>{face?.resolved ? 'Settled' : face?.expired ? 'Closed' : props.loaded ? 'Unavailable' : 'Reading'}</p>}
            {tradable && countdown(spec, props.now) ? <p className="appx-kicker">{countdown(spec, props.now)}</p> : null}
            <div className="appx-row" role="group" aria-label="Expiry">{windows.map(([key, id]) => { const sample = live.find(([x]) => x === id)![1].spec; return <button type="button" key={key} className="appx-pill" aria-pressed={key === windowKey} onClick={() => props.onPick(id)}>{windowLabel(sample)}</button>; })}</div>
            <p className="appx-kicker">Chance {state && tradable ? wholeChance(state, props.side, props.now) : '—'} · Price / 100 {lot ? `${money2(lot.premiumRaw)} mUSDC` : '—'}</p>
            <button type="button" className="appx-cta" onClick={() => props.onOpen(selected![0])}>Cover {spec.thresholdTenths / 10} mm</button>
          </section>
          <section aria-label="Markets">{cities.map(name => <section key={name}><h2 style={{ fontSize: 19, margin: '18px 0 4px' }}>{name}</h2>{live.filter(([, e]) => e.spec.city === name).map(([id, e]) => {
            const m = props.markets[id];
            let label = props.loaded ? 'Unavailable' : 'Reading';
            let rowTone: 'live' | 'soon' | 'closed' = 'closed';
            if (m) { const v = marketState(m, props.now); rowTone = v.resolved || v.expired ? 'closed' : 'live'; label = v.resolved ? 'Settled' : v.expired ? 'Closed' : wholeChance(m, 'usdcToYes', props.now); }
            return <article key={id}><button type="button" className="appx-market" aria-label={`Select ${e.spec.city} ${e.spec.thresholdTenths / 10} mm ${e.spec.start} market`} onClick={() => props.onOpen(id)}><span><strong>{e.spec.source === 'eccc' ? 'Precipitation' : 'Rain'} ≥ {e.spec.thresholdTenths / 10} mm</strong><br/><span className="appx-kicker"><span>{placeName(e.spec.stationName)}</span> · {windowLabel(e.spec)}</span></span><span className={`appx-status ${rowTone}`}>{label}</span></button>{props.verify(id)}</article>;
          })}</section>)}</section>
        </>}
        <details style={{ marginTop: 28 }}><summary>Ask the hedge helper</summary><div>{props.helper}</div></details>
        <p style={{ marginTop: 16 }}><Link to="/app/activity">Public activity</Link></p>
      </>}
      {props.tab === 'protect' && spec && <section className="pm-ticket">
        <div className="appx-city"><h1 style={{ margin: 0 }}>{city}</h1></div>
        <p className="appx-kicker"><span>{placeName(spec.stationName)}</span> · {windowLabel(spec)}</p>
        <Perils value={peril} onChange={setPeril} rainTone={tone}/>
        {peril !== 'rain' ? <Soon peril={peril} city={city} onRain={() => setPeril('rain')}/> : <>
          <div className="appx-row" role="group" aria-label="Expiry">{windows.map(([key, id]) => { const sample = live.find(([x]) => x === id)![1].spec; return <button type="button" key={key} className="appx-pill" aria-pressed={key === windowKey} onClick={() => props.onPick(id)}>{windowLabel(sample)}</button>; })}</div>
          <div className="appx-table" role="table" aria-label="Strike ladder"><div className="appx-kicker" style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1.3fr .8fr' }}><span>Trigger</span><span style={{ textAlign: 'right' }}>Chance</span><span style={{ textAlign: 'right' }}>Price / 100</span><span style={{ textAlign: 'right' }}>Multiple</span></div>
            {ladder.map(([id, e]) => {
              const m = props.markets[id];
              const v = m ? marketState(m, props.now) : null;
              const open = !!v && !v.resolved && !v.expired;
              const priced = m && open ? pricePerHundred(m, props.side, props.now) : null;
              return <button type="button" key={id} aria-pressed={id === props.selected} aria-label={`Select ${e.spec.city} ${e.spec.thresholdTenths / 10} mm ${e.spec.start} market`} onClick={() => props.onPick(id)}><span>{e.spec.thresholdTenths / 10} mm</span><span style={{ textAlign: 'right' }}>{m && open ? wholeChance(m, props.side, props.now) : '—'}</span><span style={{ textAlign: 'right' }}>{priced ? money2(priced.premiumRaw) : '—'}</span><span style={{ textAlign: 'right' }}>{priced?.multiple ?? '—'}</span></button>;
            })}
          </div>
          <p className="appx-kicker">{props.side === 'usdcToNo' ? 'Pays out below' : 'Pays out at'} {spec.thresholdTenths / 10} mm{props.side === 'usdcToYes' ? ' or more' : ''}</p>
          <p data-testid="ticket-strike">{(spec.source === 'eccc' ? 'Total precipitation' : 'Rainfall') + ` ≥ ${spec.thresholdTenths / 10} mm · ${spec.stationName}`}</p>
          <div className="appx-sides"><button type="button" aria-pressed={props.side === 'usdcToYes'} onClick={() => props.onSide('usdcToYes')}>Yes</button><button type="button" aria-pressed={props.side === 'usdcToNo'} onClick={() => props.onSide('usdcToNo')}>No</button></div>
          {props.review ?? <>
            <label htmlFor="pm-amount">Amount · mUSDC</label>
            <input id="pm-amount" className="appx-input" inputMode="decimal" value={props.amount} onChange={e => props.onAmount(e.target.value)} placeholder="Enter amount"/>
          </>}
          {props.verify(selected![0])}
          <div style={{ marginTop: 20 }}>{props.helper}</div>
        </>}
      </section>}
      {props.tab === 'wallet' && <>{props.walletTools}{props.wallet}</>}
      {props.tab === 'activity' && props.activity}
    </div>
    {dock}
    <nav className="appx-tabs" aria-label="Main"><Link to="/app" aria-current={props.tab === 'markets' ? 'page' : undefined}>Markets</Link><Link to="/app/protect" aria-current={props.tab === 'protect' ? 'page' : undefined}>Protect</Link><Link to="/app/positions" aria-current={props.tab === 'wallet' ? 'page' : undefined}>Wallet</Link></nav>
  </div></div>;
}

function Perils({ value, onChange, rainTone }: { value: Peril; onChange: (id: Peril) => void; rainTone: 'live' | 'soon' | 'closed' }) {
  return <div className="appx-chips" role="group" aria-label="Weather risk">{PERILS.map(id => { const Icon = ICONS[id]; const tone = id === 'rain' ? rainTone : 'soon'; return <button type="button" key={id} className="appx-chip" aria-pressed={value === id} aria-label={id === 'rain' ? 'Rain' : id[0].toUpperCase() + id.slice(1)} onClick={() => onChange(id)}><Icon size={18} aria-hidden="true"/><span>{id[0].toUpperCase() + id.slice(1)}</span><span className={`appx-dot ${tone}`}/></button>; })}</div>;
}

function Soon({ peril, city, onRain }: { peril: string; city: string; onRain: () => void }) {
  const Icon = ICONS[peril as Peril] ?? Wind;
  return <section className="appx-card" role="status"><Icon size={28} aria-hidden="true"/><h2 style={{ margin: '8px 0' }}>No {peril} markets in {city} yet.</h2><p className="appx-lead">{peril[0].toUpperCase() + peril.slice(1)} is not in the Devnet catalog for {city}. The rain markets in {city} are the ones you can open.</p><button type="button" className="appx-cta" onClick={onRain}>See live rain market</button></section>;
}
