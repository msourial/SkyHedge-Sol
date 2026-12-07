import {test, expect, type Page} from '@playwright/test';
import {mockChain} from './mock-chain';
import {fundMockWallet} from './pm-fixture';

async function stubShare(page: Page) {
  await page.addInitScript(() => {
    const w = window as Window & {__copied?: string[]; __shared?: {url?: string} | null};
    w.__copied = [];
    w.__shared = null;
    const clipboard = navigator.clipboard ?? ({} as Clipboard);
    clipboard.writeText = async (text: string) => {w.__copied?.push(text);};
    Object.defineProperty(navigator, 'clipboard', {value: clipboard, configurable: true});
    navigator.share = async (data: ShareData) => {w.__shared = data;};
  });
}

test('share link prefills review at 390px and does not send', async ({page}) => {
  const chain = await mockChain(page);
  let sends = 0;
  await page.route('https://pm-amm-devnet.vercel.app/api/faucet', route => {
    fundMockWallet(chain.accounts, route.request().postDataJSON().wallet);
    return route.fulfill({json: {ok: true, signature: '1'.repeat(64), amount: 1000, sol: 0.02}});
  });
  page.on('request', request => {
    const body = request.postData() ?? '';
    if (request.url().includes('api.devnet.solana.com') && body.includes('sendTransaction')) sends++;
  });
  await stubShare(page);
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/app');
  await expect(page.getByText('1,000 mUSDC available')).toBeVisible();
  await page.getByRole('button', {name: 'Select New York 0.5 in 2026-12-14 market', exact: true}).click();
  await page.getByRole('button', {name: 'No', exact: true}).click();
  await page.getByLabel('Amount · mUSDC').fill('10');
  await page.getByRole('button', {name: 'Review trade', exact: true}).click();
  const review = page.getByRole('region', {name: 'Review trade'});
  await expect(review.getByRole('heading', {name: 'Review your trade'})).toBeVisible();
  await review.getByRole('button', {name: 'Copy link', exact: true}).click();
  await review.getByRole('button', {name: 'Share', exact: true}).click();
  const copied = await page.evaluate(() => (window as Window & {__copied: string[]}).__copied.at(-1) ?? '');
  const shared = await page.evaluate(() => (window as Window & {__shared: {url?: string} | null}).__shared);
  const owner = await page.locator('.pm-balance small').getAttribute('title');
  expect(copied).toContain('/app?');
  expect(copied).toContain('side=no');
  expect(copied).toContain('budget=10');
  expect(owner && copied.includes(owner)).toBe(false);
  expect(shared?.url).toBe(copied);
  expect(sends).toBe(0);
  await page.screenshot({path: '/opt/cursor/artifacts/share-review-390.png'});
  await page.goto(copied);
  await expect(page.getByRole('heading', {name: 'Review your trade'})).toBeVisible();
  await expect(page.getByRole('region', {name: 'Review trade'})).toContainText('10 mUSDC');
  await expect(page.locator('.pm-ticket').getByRole('heading', {name: 'New York', exact: true})).toBeVisible();
  await expect(page.getByText(/No shares$/)).toBeVisible();
  expect(sends).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({path: '/opt/cursor/artifacts/share-opened-390.png'});
});

test('a quoted hedge can be shared without leaving basic mode', async ({page}) => {
  await mockChain(page);
  await stubShare(page);
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/app');
  await page.getByText('Ask the hedge helper', {exact: true}).click();
  const helper = page.getByRole('region', {name: 'Hedge helper'});
  await helper.getByLabel('Describe your weather hedge').fill("I'm in Montreal, hedge against snow Dec 14 to Dec 16, max 20");
  await helper.getByRole('button', {name: 'Send'}).click();
  const suggested = helper.getByRole('article', {name: 'Suggested trade'});
  await expect(suggested.getByRole('heading', {name: 'Montreal · Yes'})).toBeVisible();
  await suggested.getByRole('button', {name: 'Copy link', exact: true}).click();
  const copied = await page.evaluate(() => (window as Window & {__copied: string[]}).__copied.at(-1) ?? '');
  expect(copied).toContain('side=yes');
  expect(copied).toContain('HMN86GTepwSTUdLfKTUvk93V9hpph562EXHeoo6vPYqu');
  expect(copied).not.toContain('wallet');
});

test('short window, status colors and weather filters at 390px', async ({page}) => {
  await mockChain(page);
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/app');
  await expect(page.locator('.pm-status-live').first()).toHaveText('Trading open');
  await expect(page.getByText('Central Park, NYC').first()).toBeVisible();
  await page.getByRole('group', {name: 'Weather risk'}).getByRole('button', {name: 'Wind', exact: true}).click();
  await expect(page.getByRole('status').filter({hasText: 'No wind markets in New York yet.'})).toBeVisible();
  await expect(page.getByRole('button', {name: /Select New York/})).toHaveCount(0);
  await page.getByRole('group', {name: 'Weather risk'}).getByRole('button', {name: 'Cold', exact: true}).click();
  await expect(page.getByText(/No cold markets in New York yet/)).toBeVisible();
  await page.getByRole('group', {name: 'Weather risk'}).getByRole('button', {name: 'Rain', exact: true}).click();
  await page.getByRole('button', {name: 'Choose city, New York'}).click();
  await page.getByRole('group', {name: 'City'}).getByRole('button', {name: 'Toronto', exact: true}).click();
  await expect(page.getByRole('heading', {level: 1})).toContainText('Toronto');
  await expect(page.getByRole('button', {name: /Select Toronto/}).first()).toBeVisible();
  await page.goto('/app/activity');
  const planned = page.getByRole('article').filter({hasText: 'SHORT WINDOW'});
  await expect(planned.locator('.pm-status')).toHaveText('Soon');
  await expect(planned.locator('.pm-status')).toHaveClass(/pm-status-soon/);
  await expect(planned.getByText(/Trading closes in/)).toBeVisible();
  const settled = page.getByRole('article').filter({hasText: 'KNOWN-OUTCOME MECHANICS DEMO'});
  await expect(settled.locator('.pm-status')).toHaveText('Settled');
  await expect(settled.locator('.pm-status')).toHaveClass(/pm-status-closed/);
  await expect(settled.getByText('No won', {exact: true})).toBeVisible();
  await page.getByRole('button', {name: 'Select New York 0.39 in 2026-12-05 market', exact: true}).click();
  await expect(page.getByRole('region', {name: 'Planned market'})).toContainText('not created yet');
  await expect(page.getByRole('button', {name: 'Review trade', exact: true})).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await planned.scrollIntoViewIfNeeded();
  await planned.screenshot({path: '/opt/cursor/artifacts/short-market-card-390.png'});
  await page.setViewportSize({width: 1280, height: 900});
  await page.screenshot({path: '/opt/cursor/artifacts/markets-desktop.png'});
});

test('an unreachable faucet does not block the next funding attempt', async ({page}) => {
  const chain = await mockChain(page);
  let requests = 0;
  await page.route('https://pm-amm-devnet.vercel.app/api/faucet', route => {
    requests++;
    if (requests === 1) return route.abort('failed');
    fundMockWallet(chain.accounts, route.request().postDataJSON().wallet);
    return route.fulfill({json: {ok: true, signature: '1'.repeat(64), amount: 1000, sol: 0.02}});
  });
  await page.goto('/app');
  await expect(page.getByRole('alert').filter({hasText: /unreachable/i})).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).some(key => key.startsWith('skyhedge-pm-faucet:')))).toBe(false);
  await page.reload();
  await expect(page.getByText('1,000 mUSDC available')).toBeVisible();
  expect(requests).toBe(2);
});
