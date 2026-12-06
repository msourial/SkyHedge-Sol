import type { ReactNode } from 'react';
import { CaretRight } from '@phosphor-icons/react';
import type { MarketAccount } from '@pm-amm/sdk';
import { marketState } from '@shared/pm-amm/trading';
import type { MarketSpec } from '@shared/pm-amm/spec';
import { countdown, placeName, settlementNote, wholeChance, windowLabel } from './present';
import { marketSelectName, rainFace } from '@shared/pm-amm/display-units';
import { PerilAvatar, type Peril } from './glyphs';
import { ChoicePill, Reveal, Shimmer, SlidingPills, TweenText } from './motion';

type Entry = { spec: MarketSpec; name: string };
type Live = [string, Entry];
type Tone = 'live' | 'soon' | 'closed';

export function Hero(props: {
  spec: MarketSpec;
  state?: MarketAccount;
  loaded: boolean;
  now: number;
  markets: Live[];
  selectedId: string;
  onPick: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  const shown = rainFace(props.spec);
  const tone = statusTone(props.state, props.now);
  const face = props.state ? marketState(props.state, props.now) : null;
  const open = !!face && !face.resolved && !face.expired;
  const chance = props.state && open ? wholeChance(props.state, 'usdcToYes', props.now) : '—';
  return (
    <section className="appx-hero appx-sky" aria-label="Selected market">
      <div className="appx-herotop">
        <PerilAvatar peril="rain" size={44} />
        <div>
          <Reveal><p className="appx-cardtitle">Rain in {props.spec.city}</p></Reveal>
          <p className="appx-kicker"><span>{placeName(props.spec.stationName)}</span> · {windowLabel(props.spec)}</p>
        </div>
      </div>
      <p className="appx-kicker appx-pays">Pays out at</p>
      <Reveal delay={0.08}><p className="appx-numline"><span className="appx-num">{shown.amount}</span><span className="appx-unit">{shown.more}</span></p></Reveal>
      <div className="appx-strikes" role="group" aria-label="Trigger">
        <span className="appx-kicker">Trigger</span>
        <SlidingPills layoutId={`trigger-${props.spec.city}`}>
          {props.markets.map(([id, entry]) => (
            <ChoicePill key={id} pressed={id === props.selectedId} onClick={() => props.onPick(id)}>
              {rainFace(entry.spec).label}
            </ChoicePill>
          ))}
        </SlidingPills>
      </div>
      <div className="appx-stats">
        <div className="appx-stat"><span className="appx-kicker">Yes chance</span><b>{props.loaded || props.state ? <TweenText text={chance} /> : <Shimmer label="Reading chance" />}</b></div>
        <div className="appx-stat"><span className="appx-kicker">Status</span><span className={`pm-status pm-status-${tone}`}>{statusLabel(props.state, props.loaded, props.now)}</span></div>
      </div>
      {open && countdown(props.spec, props.now) ? <p className="appx-kicker" style={{ marginTop: 8 }}>{countdown(props.spec, props.now)}</p> : null}
      {open && settlementNote(props.spec) ? <p className="appx-kicker">{settlementNote(props.spec)}</p> : null}
      <button type="button" className="appx-cover" onClick={() => props.onOpen(props.selectedId)}>Cover {shown.label}</button>
      <p className="appx-footnote">Yes chance is the pool price, not a weather forecast.</p>
    </section>
  );
}

export function MarketArticle({ id, entry, market, loaded, now, onOpen, verify }: { id: string; entry: Entry; market?: MarketAccount; loaded: boolean; now: number; onOpen: (id: string) => void; verify: ReactNode }) {
  const spec = entry.spec;
  const view = market ? marketState(market, now) : null;
  const open = !!view && !view.resolved && !view.expired;
  const title = `Rain ≥ ${rainFace(spec).label}`;
  return (
    <article>
      <button type="button" className="appx-rowbtn" aria-label={marketSelectName(spec)} onClick={() => onOpen(id)}>
        <PerilAvatar peril="rain" size={40} />
        <span className="appx-rowmain"><strong>{title}</strong><span className="appx-kicker"><span>{placeName(spec.stationName)}</span> · {windowLabel(spec)}</span></span>
        <span className={open ? 'appx-yes' : 'appx-yes closed'}>
          {open && market ? <><b><TweenText text={wholeChance(market, 'usdcToYes', now)} /></b> Yes</> : !market && !loaded ? <Shimmer label="Reading" /> : statusLabel(market, loaded, now)}
          <CaretRight size={16} weight="bold" color="#7A8696" aria-hidden="true" />
        </span>
      </button>
      {verify}
    </article>
  );
}

export function Soon({ peril, city, onRain }: { peril: Peril; city: string; onRain: () => void }) {
  const name = peril[0].toUpperCase() + peril.slice(1);
  return (
    <section className="appx-card" role="status">
      <PerilAvatar peril={peril} size={44} />
      <h2 style={{ marginTop: 8 }}>No {peril} markets in {city} yet.</h2>
      <p className="appx-kicker">{name} is not in the Devnet catalog for {city}. The rain markets in {city} are the ones you can open.</p>
      <button type="button" className="appx-cover" onClick={onRain}>See live rain market</button>
    </section>
  );
}

function statusTone(state: MarketAccount | undefined, now: number): Tone {
  if (!state) return 'closed';
  const face = marketState(state, now);
  if (face.resolved || face.expired) return 'closed';
  return 'live';
}

function statusLabel(state: MarketAccount | undefined, loaded: boolean, now: number) {
  if (!state) return loaded ? 'Unavailable' : 'Reading';
  const face = marketState(state, now);
  if (face.resolved) return 'Settled';
  if (face.expired) return 'Closed';
  return 'Trading open';
}
