import { test } from 'node:test';
import assert from 'node:assert/strict';
import BN from 'bn.js';
import type { MarketAccount } from '@pm-amm/sdk';
import catalog from './markets.devnet.json';
import { suggestHedge, type HedgeCatalog } from './hedge-helper.ts';
import { formatTrigger } from './display-units.ts';
import { helperExamples } from './helper-examples.ts';

const now = new Date('2026-12-05T12:00:00Z');
const nowSec = Math.floor(now.getTime() / 1000);
const listed = Object.fromEntries(Object.entries(catalog).filter(([, entry]) => !entry.hidden)) as HedgeCatalog;
const fixed = (n: number) => new BN(BigInt(Math.round(n * 2 ** 32)).toString()).shln(16);

function openState(endTs: number): MarketAccount {
  const seconds = Math.max(endTs - nowSec, 1);
  return { endTs: new BN(endTs), lastAccrualTs: new BN(nowSec), lZero: fixed(100e6 / 0.3989422804014327 / Math.sqrt(seconds)), reserveYes: fixed(70e6), reserveNo: fixed(120e6), resolved: false, winningSide: 0 } as MarketAccount;
}

test('New York chips use round inches from live markets and skip the October window', () => {
  const chips = helperExamples(listed, 'New York', nowSec).map((chip) => chip.text);
  assert.ok(chips.length >= 3 && chips.length <= 4);
  assert.ok(chips.some((text) => text === 'New York rain next week, budget 20 mUSDC'));
  assert.ok(chips.some((text) => text.includes('over 1 in') && text.includes('Dec 14-16') && text.includes('budget 25 mUSDC')));
  assert.ok(chips.some((text) => text === "I'm running an outdoor event in New York next week, what can I hedge?"));
  assert.ok(chips.every((text) => !text.includes('mm') && !text.includes('0.98') && !/Oct/.test(text) && !/Montreal/.test(text) && !/snow/.test(text)));
});

test('1 in maps to the live 0.98 in New York market', () => {
  const states = Object.fromEntries(Object.entries(listed).map(([address, entry]) => [address, openState(entry.spec.endTs)]));
  const result = suggestHedge('New York rain over 1 in Dec 14-16, budget 20 mUSDC', listed, states, now);
  assert.equal(result.suggestion?.market.spec.thresholdTenths, 250);
  assert.equal(result.suggestion?.market.spec.city, 'New York');
  assert.equal(formatTrigger('New York', 'rain', 25).label, '0.98 in');
});

test('chips are hidden when the city has no open markets', () => {
  assert.deepEqual(helperExamples({}, 'New York', nowSec), []);
  const past = Object.fromEntries(Object.entries(listed).filter(([, entry]) => entry.spec.end < '2026-12-05'));
  assert.deepEqual(helperExamples(past, 'New York', nowSec), []);
});
