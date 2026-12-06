import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { MarketAccount, SwapDirection } from '@pm-amm/sdk';
import { CaretDown } from '@phosphor-icons/react';
import { marketState } from '@shared/pm-amm/trading';
import type { MarketSpec } from '@shared/pm-amm/spec';
import { marketSelectName, rainFace } from '@shared/pm-amm/display-units';
import { money2, orderCities, placeName, pricePerHundred, wholeChance, windowLabel } from './present';
import { PERILS, PerilAvatar, TabIcon, type Peril } from './glyphs';
import { Hero, MarketArticle, Soon } from './market-rows';
import { WalletWaitlist } from './wallet-waitlist';
import { ChoicePill, PhoneFrame, Rise, Screen, Shimmer, SlidingPills, SuccessMark, TweenText } from './motion';
import './app-home.css';

type Entry = { spec: MarketSpec; name: string };
export type AppTab = 'markets' | 'protect' | 'wallet' | 'activity';
type Live = [string, Entry];

export function AppHome(props: {
  tab: AppTab;
  entries: Live[];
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
  openCovers: number;
  onPick: (id: string) => void;
  onOpen: (id: string) => void;
  onSide: (side: SwapDirection) => void;
  onAmount: (value: string) => void;
  onReview: () => void;
  verify: (id: string) => ReactNode;
  celebrate?: boolean;
  celebratePayout?: string;
}) {
  const live = props.entries.filter(([, entry]) => !entry.spec.historicalDemo);
  const cities = orderCities(live.map(([, entry]) => entry.spec.city));
  const selected = live.find(([id]) => id === props.selected) ?? live[0];
  const city = selected?.[1].spec.city ?? cities[0] ?? '';
  const [peril, setPeril] = useState<Peril>('rain');
  const [cityOpen, setCityOpen] = useState(false);
  const inCity = live.filter(([, entry]) => entry.spec.city === city);
  const windows = [...new Map(inCity.map(([id, entry]) => [`${entry.spec.start}|${entry.spec.end}`, id] as const)).entries()];
  const windowKey = selected ? `${selected[1].spec.start}|${selected[1].spec.end}` : '';
  const ladder = inCity.filter(([, entry]) => `${entry.spec.start}|${entry.spec.end}` === windowKey).sort((a, b) => a[1].spec.thresholdTenths - b[1].spec.thresholdTenths);
  const spec = selected?.[1].spec;
  const state = selected ? props.markets[selected[0]] : undefined;
  const face = state ? marketState(state, props.now) : null;
  const tradable = !!face && !face.resolved && !face.expired;
  const lot = state && tradable ? pricePerHundred(state, props.side, props.now) : null;
  const payText = props.amount && Number.isFinite(Number(props.amount)) ? `${Number(props.amount).toFixed(2)} mUSDC` : lot ? `${money2(lot.premiumRaw)} mUSDC` : '—';
  const pickCity = (name: string) => {
    const row = live.find(([, entry]) => entry.spec.city === name);
    if (row) props.onPick(row[0]);
    setCityOpen(false);
  };
  const dock = props.tab === 'protect' && peril === 'rain' && spec && !props.review ? (
    <div className="appx-dock">
      <p className="appx-kicker">Pay {payText === '—' ? payText : <TweenText text={payText} />} · payout 100.00 mUSDC if this side wins</p>
      <button type="button" className="appx-cover" aria-label="Review trade" disabled={props.busy || !!props.reason} onClick={props.onReview}>Protect {rainFace(spec).label}</button>
      {props.reason ? (props.reason.startsWith('Prices are still loading') ? <Shimmer label={props.reason} /> : <p className="appx-footnote" role="status">{props.reason}</p>) : null}
    </div>
  ) : null;

  return (
    <div className="appx">
      <PhoneFrame>
        <div className={dock ? 'appx-body appx-body-dock' : 'appx-body'}>
        <Screen key={props.tab}>
          {props.alerts}
          {props.balance}
          {props.tab === 'markets' && (
            <>
              <Header city={city} open={cityOpen} onToggle={() => setCityOpen((value) => !value)} tools={props.tools} />
              {cityOpen ? <CityList cities={cities} city={city} onPick={pickCity} /> : null}
              <PerilTiles value={peril} onChange={setPeril} />
              {peril !== 'rain' ? <Soon peril={peril} city={city} onRain={() => setPeril('rain')} /> : spec && selected && (
                <section aria-label="Markets" className="appx-markets" key={`${city}-${peril}`}>
                  <Rise index={0}><Hero spec={spec} state={state} loaded={props.loaded} now={props.now} markets={inCity} selectedId={selected[0]} onPick={props.onPick} onOpen={props.onOpen} /></Rise>
                  {[city, ...cities.filter((name) => name !== city)].map((name, index) => {
                    const rows = live.filter(([, entry]) => entry.spec.city === name);
                    return (
                      <Rise key={name} index={index + 1}>
                      <section>
                        <div className="appx-sec"><h2>{name}</h2><span className="appx-kicker">{rows.length} {rows.length === 1 ? 'market' : 'markets'}</span></div>
                        <div className="appx-group">
                          {rows.map(([id, entry], row) => <Rise key={id} index={row}><MarketArticle id={id} entry={entry} market={props.markets[id]} loaded={props.loaded} now={props.now} onOpen={props.onOpen} verify={props.verify(id)} /></Rise>)}
                        </div>
                      </section>
                      </Rise>
                    );
                  })}
                </section>
              )}
              {props.helper}
              <p style={{ marginTop: 16 }}><Link to="/app/activity">Public activity</Link></p>
            </>
          )}
          {props.tab === 'protect' && spec && selected && (
            <section className="pm-ticket">
              <Header city={city} open={cityOpen} onToggle={() => setCityOpen((value) => !value)} tools={props.tools} />
              {cityOpen ? <CityList cities={cities} city={city} onPick={pickCity} /> : null}
              <p className="appx-kicker" style={{ marginTop: 8 }}><span>{placeName(spec.stationName)}</span> · {windowLabel(spec)}</p>
              <PerilTiles value={peril} onChange={setPeril} />
              {peril !== 'rain' ? <Soon peril={peril} city={city} onRain={() => setPeril('rain')} /> : (
                <>
                  <div className="appx-hero appx-sky" key={`${spec.city}-${spec.start}-${spec.thresholdTenths}-${peril}`}>
                    <div className="appx-herotop"><PerilAvatar peril={peril} size={44} /><p className="appx-kicker" style={{ margin: 0 }}>{props.side === 'usdcToNo' ? 'Pays out below' : 'Pays out at'}</p></div>
                    <p className="appx-numline"><span className="appx-num">{rainFace(spec).amount}</span><span className="appx-unit">{props.side === 'usdcToNo' ? rainFace(spec).below : rainFace(spec).more}</span></p>
                    <p className="appx-kicker">Rain</p>
                    <div className="appx-sides" role="group" aria-label="Side">
                      <button type="button" aria-pressed={props.side === 'usdcToYes'} onClick={() => props.onSide('usdcToYes')}>Yes</button>
                      <button type="button" aria-pressed={props.side === 'usdcToNo'} onClick={() => props.onSide('usdcToNo')}>No</button>
                    </div>
                  </div>
                  <div className="appx-strikes" role="group" aria-label="Expiry">
                    <span className="appx-kicker">Expiry</span>
                    <SlidingPills layoutId="expiry" selection={windowKey}>
                      {windows.map(([key, id]) => {
                        const sample = live.find(([item]) => item === id)![1].spec;
                        return <ChoicePill key={key} pressed={key === windowKey} onClick={() => props.onPick(id)}>{windowLabel(sample)}</ChoicePill>;
                      })}
                    </SlidingPills>
                  </div>
                  <div className="appx-ladder" role="table" aria-label="Strike ladder">
                    <div className="appx-lhead"><span>Trigger</span><span>Chance</span><span>Price / 100</span><span>Multiple</span></div>
                    <div key={`${peril}-${windowKey}`} className="appx-ladder-rows">
                    {ladder.map(([id, entry], index) => {
                      const market = props.markets[id];
                      const view = market ? marketState(market, props.now) : null;
                      const open = !!view && !view.resolved && !view.expired;
                      const priced = market && open ? pricePerHundred(market, props.side, props.now) : null;
                      return (
                        <Rise key={id} index={index} from="right">
                        <button type="button" aria-pressed={id === props.selected} aria-label={marketSelectName(entry.spec)} onClick={() => props.onPick(id)}>
                          <span>{rainFace(entry.spec).label}</span>
                          <span><TweenText text={market && open ? wholeChance(market, props.side, props.now) : '—'} /></span>
                          <span><TweenText text={priced ? money2(priced.premiumRaw) : '—'} /></span>
                          <span><TweenText text={priced?.multiple ?? '—'} /></span>
                        </button>
                        </Rise>
                      );
                    })}
                    </div>
                  </div>
                  <p className="appx-footnote">Chance is the pool price for a tiny trade. Price per 100 is the cost of a 100 mUSDC payout, and a thin pool can move that cost away from the chance.</p>
                  <p data-testid="ticket-strike">{`Rain ≥ ${rainFace(spec).label} · ${spec.stationName}`}</p>
                  {!props.review && (
                    <>
                      <label className="appx-label" htmlFor="pm-amount">Amount · mUSDC</label>
                      <input id="pm-amount" className="appx-input" inputMode="decimal" value={props.amount} onChange={(event) => props.onAmount(event.target.value)} placeholder="Enter amount" />
                    </>
                  )}
                  {props.verify(selected[0])}
                  <div style={{ marginTop: 16 }}>{props.helper}</div>
                </>
              )}
            </section>
          )}
          {props.tab === 'wallet' && (
            <>
              <div className="appx-head"><h1 className="appx-screen">Wallet</h1><span className="appx-grow"><Devnet /></span></div>
              <section className="appx-hero" aria-label="Open covers">
                <p className="appx-kicker">Open covers</p>
                <p className="appx-count">{props.openCovers}</p>
                <p className="appx-kicker">{props.openCovers ? 'Open in this wallet' : 'No open covers in this wallet yet.'}</p>
              </section>
              {props.walletTools}
              {props.wallet}
              <WalletWaitlist />
            </>
          )}
          {props.tab === 'activity' && props.activity}
        </Screen>
        {props.tab === 'protect' ? props.review : null}
        </div>
        {dock}
        {props.celebrate ? <SuccessMark payout={props.celebratePayout} /> : null}
        <nav className="appx-tabs" aria-label="Main">
          <Link to="/app" aria-current={props.tab === 'markets' ? 'page' : undefined}><TabIcon name="markets" />Markets</Link>
          <Link to="/app/protect" aria-current={props.tab === 'protect' ? 'page' : undefined}><TabIcon name="protect" />Protect</Link>
          <Link to="/app/positions" aria-current={props.tab === 'wallet' ? 'page' : undefined}><TabIcon name="wallet" />Wallet</Link>
        </nav>
      </PhoneFrame>
    </div>
  );
}

function Header({ city, open, onToggle, tools }: { city: string; open: boolean; onToggle: () => void; tools?: ReactNode }) {
  return (
    <div className="appx-head">
      <div className="appx-citypill">
        <span className="appx-mono" aria-hidden="true">{initials(city)}</span>
        <h1>{city}</h1>
        <button type="button" className="appx-caret" aria-label={`Choose city, ${city}`} aria-expanded={open} onClick={onToggle}><CaretDown size={16} weight="bold" aria-hidden="true" /></button>
      </div>
      <span className="appx-grow"><Devnet /><Link className="appx-about" to="/">About</Link>{tools}</span>
    </div>
  );
}

function Devnet() {
  return <span className="appx-dev"><i className="appx-dot" aria-hidden="true" />Devnet</span>;
}

function CityList({ cities, city, onPick }: { cities: string[]; city: string; onPick: (name: string) => void }) {
  return (
    <div className="appx-cities appx-enter" role="group" aria-label="City">
      {cities.map((name) => <button type="button" key={name} aria-pressed={name === city} onClick={() => onPick(name)}>{name}</button>)}
    </div>
  );
}

function PerilTiles({ value, onChange }: { value: Peril; onChange: (id: Peril) => void }) {
  return (
    <div className="appx-tiles" role="group" aria-label="Weather risk">
      {PERILS.map((id) => (
        <button type="button" key={id} className="appx-tile" aria-pressed={value === id} aria-label={label(id)} onClick={() => onChange(id)}>
          <PerilAvatar peril={id} size={32} />
          <span>{label(id)}</span>
        </button>
      ))}
    </div>
  );
}

function label(id: string) {
  return id[0].toUpperCase() + id.slice(1);
}

function initials(city: string) {
  if (city === 'New York') return 'NY';
  return city.split(' ').map((word) => word[0]).join('').slice(0, 2).toUpperCase();
}
