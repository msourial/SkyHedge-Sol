import {useState} from 'react';
import {hedgeSharePath, type HedgeShare} from '@shared/pm-amm/share-link';

export function ShareHedge({market, side, budget}: HedgeShare) {
  const path = hedgeSharePath({market, side, budget});
  const [note, setNote] = useState('');
  const [link, setLink] = useState('');
  function absolute() {
    return new URL(path, window.location.origin).toString();
  }
  async function copy() {
    const url = absolute();
    try {
      await navigator.clipboard.writeText(url);
      setLink('');
      setNote('Link copied. It opens this market, side and budget for review. It does not trade.');
    } catch {
      setLink(url);
      setNote('Copy this link. It does not trade, and it has no wallet data.');
    }
  }
  async function nativeShare() {
    const url = absolute();
    try {
      await navigator.share({title: 'SkyHedge Devnet hedge', text: 'Review this weather hedge. The link does not trade.', url});
      setNote('Share sheet opened.');
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      await copy();
    }
  }
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  return <div className="pm-share">
    <button type="button" onClick={() => void copy()}>Copy link</button>
    {canShare && <button type="button" onClick={() => void nativeShare()}>Share</button>}
    {note && <p className="pm-small" role="status">{note}</p>}
    {link && <input readOnly value={link} aria-label="Hedge link"/>}
  </div>;
}
