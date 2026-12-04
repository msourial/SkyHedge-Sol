import {useEffect, useMemo, useState, type ReactNode} from 'react';
import type {MarketAccount} from '@pm-amm/sdk';
import {CloudRain, ChevronRight} from 'lucide-react';
import {marketState} from '@shared/pm-amm/trading';
import {marketEyebrow, sourceQueryUrl, strikeSentence, verifyLinkLabel} from '@shared/pm-amm/copy';
import {BROWSE_PERILS, cityNames, matchesCity, matchesPeril, perilEmptyCopy, type BrowsePeril} from '@shared/pm-amm/market-browse';
import {chainStatus, countdownLabel, plannedStatus} from '@shared/pm-amm/market-status';
import type {MarketSpec} from '@shared/pm-amm/spec';

export interface ListedMarket {spec: MarketSpec; name: string}
export interface PlannedMarket {id: string; spec: MarketSpec}

const PERIL_LABEL: Record<BrowsePeril, string> = {
  all: 'All weather',
  rain: 'Rain',
  snow: 'Snow',
  wind: 'Wind',
  heat: 'Heat',
  cold: 'Cold',
};

function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const timer = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 30000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function PmMarketList({entries, markets, selected, planned, onSelect, verify}: {
  entries: [string, ListedMarket][];
  markets: Record<string, MarketAccount>;
  selected: string;
  planned: PlannedMarket | null;
  onSelect: (id: string) => void;
  verify: (address: string) => ReactNode;
}) {
  const now = useNow();
  const [city, setCity] = useState('all');
  const [peril, setPeril] = useState<BrowsePeril>('all');
  const liveEntries = entries.filter(([, entry]) => !entry.spec.historicalDemo);
  const examples = entries.filter(([, entry]) => entry.spec.historicalDemo);
  const cities = useMemo(() => cityNames(liveEntries.map(([, entry]) => entry)), [liveEntries]);
  const visible = liveEntries.filter(([, entry]) => matchesCity(entry, city) && matchesPeril(entry, peril));
  const visibleExamples = examples.filter(([, entry]) => matchesCity(entry, city) && matchesPeril(entry, peril));
  const showPlanned = !!planned && matchesCity({name: '', spec: planned.spec}, city) && matchesPeril({name: 'RAIN:', spec: planned.spec}, peril);
  const groups = new Map<string, [string, ListedMarket][]>();
  for (const row of visible) {
    const name = row[1].spec.city;
    groups.set(name, [...(groups.get(name) ?? []), row]);
  }
  const empty = perilEmptyCopy(peril) ?? (visible.length || showPlanned ? null : 'No listed market for this city and weather risk.');
  return <section className="pm-market-list" aria-label="Markets">
    <div className="pm-filters" role="group" aria-label="City">{['all', ...cities].map(name => <button key={name} type="button" aria-pressed={city === name} onClick={() => setCity(name)}>{name === 'all' ? 'All cities' : name}</button>)}</div>
    <div className="pm-filters" role="group" aria-label="Weather risk">{BROWSE_PERILS.map(id => <button key={id} type="button" className={perilEmptyCopy(id) ? 'pm-peril-soon' : undefined} aria-label={PERIL_LABEL[id]} aria-pressed={peril === id} onClick={() => setPeril(id)}>{PERIL_LABEL[id]}{perilEmptyCopy(id) ? <span className="pm-soon-mark">Soon</span> : null}</button>)}</div>
    {empty && <p className="pm-empty" role="status">{empty}</p>}
    {showPlanned && planned && <PlannedCard spec={planned.spec} now={now} selected={selected === planned.id} onSelect={() => onSelect(planned.id)}/>}
    {[...groups.entries()].map(([name, rows]) => <div key={name} className="pm-city-group"><p className="pm-city-label">{name}</p>{rows.map(([address, entry]) => {
      const state = markets[address];
      let view: ReturnType<typeof marketState> | null = null;
      if (state) {try {view = marketState(state, now);} catch {view = null;}}
      const chip = chainStatus(view);
      const winner = view?.winner === 'yes' ? 'Yes won' : view?.winner === 'no' ? 'No won' : null;
      return <article key={address} className={`pm-card ${selected === address ? 'pm-selected' : ''}`}>
        <div className="pm-card-top"><span className="pm-eyebrow">{marketEyebrow(entry.spec)}</span><span className={`pm-status pm-status-${chip.kind}`}>{chip.label}</span></div>
        <h2>{entry.spec.city}<CloudRain aria-hidden="true"/></h2>
        <p>{entry.spec.stationName}</p>
        <p className="pm-strike">{strikeSentence(entry.spec)}</p>
        <div className="pm-market-bottom">
          <div><small>{view?.resolved ? 'Result' : 'Yes price'}</small><strong>{winner ?? (view ? `${(view.price * 100).toFixed(2)}¢` : '—')}</strong></div>
          <button type="button" aria-label={`Select ${entry.spec.city} ${entry.spec.thresholdTenths / 10} mm ${entry.spec.start} ${entry.spec.historicalDemo ? 'demo' : 'market'}`} onClick={() => onSelect(address)}>{view?.resolved ? 'View result' : 'Trade'}<ChevronRight size={16}/></button>
        </div>
        <small>Trading ends {new Date(entry.spec.endTs * 1000).toLocaleString()} · your local time</small>
        <p className="pm-countdown">{countdownLabel(entry.spec.endTs, now)}</p>
        {verify(address)}
      </article>;
    })}</div>)}
    {!!visibleExamples.length && <section className="pm-example" aria-label="Completed example"><h3>See a completed payout</h3><p>This settled market is an example of a finished hedge. It is not open for trading.</p>{visibleExamples.map(([address, entry]) => {
      const state = markets[address];
      let view: ReturnType<typeof marketState> | null = null;
      if (state) {try {view = marketState(state, now);} catch {view = null;}}
      const chip = chainStatus(view);
      const winner = view?.winner === 'yes' ? 'Yes won' : view?.winner === 'no' ? 'No won' : null;
      return <article key={address} className={`pm-card ${selected === address ? 'pm-selected' : ''}`}>
        <div className="pm-card-top"><span className="pm-eyebrow">{marketEyebrow(entry.spec)}</span><span className={`pm-status pm-status-${chip.kind}`}>{chip.label}</span></div>
        <h2>{entry.spec.city}<CloudRain aria-hidden="true"/></h2>
        <p>{entry.spec.stationName}</p>
        <p className="pm-strike">{strikeSentence(entry.spec)}</p>
        <div className="pm-market-bottom"><div><small>Result</small><strong>{winner ?? 'Settled'}</strong></div>
          <button type="button" aria-label={`Select ${entry.spec.city} ${entry.spec.thresholdTenths / 10} mm ${entry.spec.start} demo`} onClick={() => onSelect(address)}>View result<ChevronRight size={16}/></button>
        </div>
        {verify(address)}
      </article>;
    })}</section>}
  </section>;
}

function PlannedCard({spec, now, selected, onSelect}: {spec: MarketSpec; now: number; selected: boolean; onSelect: () => void}) {
  const chip = plannedStatus(spec.endTs, now);
  return <article className={`pm-card ${selected ? 'pm-selected' : ''}`}>
    <div className="pm-card-top"><span className="pm-eyebrow">{marketEyebrow(spec)} · SHORT WINDOW</span><span className={`pm-status pm-status-${chip.kind}`}>{chip.label}</span></div>
    <h2>{spec.city}<CloudRain aria-hidden="true"/></h2>
    <p>{spec.stationName}</p>
    <p className="pm-strike">{strikeSentence(spec)}</p>
    <p className="pm-countdown">{countdownLabel(spec.endTs, now)}</p>
    <p>{chip.kind === 'soon' ? 'Not on Devnet yet. Trading would close one second before local midnight at the start of this observation day.' : 'This window closed before the market was created on Devnet.'}</p>
    <div className="pm-market-bottom"><div><small>Yes price</small><strong>—</strong></div><div><small>Probability</small><strong>—</strong></div>
      <button type="button" aria-label={`Select ${spec.city} ${spec.thresholdTenths / 10} mm ${spec.start} market`} onClick={onSelect}>View plan<ChevronRight size={16}/></button>
    </div>
    <small>Planned close {new Date(spec.endTs * 1000).toLocaleString()} · your local time</small>
    <details className="pm-verify"><summary>How to verify</summary><p>Station {spec.station} · {spec.stationName}</p><p>{spec.start} – {spec.end}, inclusive. One observation day.</p><a href={sourceQueryUrl(spec)} target="_blank" rel="noreferrer">{verifyLinkLabel(spec)}</a><p>NOAA daily precipitation for this station is the settlement source after the day ends. This card is the plan; no market account exists until create succeeds.</p></details>
  </article>;
}
