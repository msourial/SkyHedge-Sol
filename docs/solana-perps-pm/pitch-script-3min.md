# Pitch video script (3 minutes max)

Spoken draft for the official pitch video (limit: 3 minutes). Target length is about 400 spoken words, at a calm pace.

**Status:** Miro approved this 3-minute script. A pitch v2 revision is still pending. Do not record over this script until that revision lands, unless Miro says to use this cut. Record from the latest approved app build. Prefer the mobile app for on-screen footage; use the `pm-amm-web` `/app` flow at a phone-sized viewport if Seeker footage is not yet approved. Do not cover buttons, numbers, charts, or sheet text with captions. On-screen text should be short labels only. This is Solana Devnet. Do not describe Mainnet. Keep the language as weather hedging for anyone, not a single-event product.

The how-it-works clip previously embedded on the landing page was reverted on `pm-amm-web` (commit `1b7b6a6`, “wrong UI; re-record from mobile app”). Do not reuse that clip.

Word count of the voiceover below (body only): see checklist after recording; draft is written to land near 400 words.

## Shot list and voiceover

### 0:00–0:08 — Title

**On screen:** Title card, “SkyHedge.”

**VO:**
SkyHedge.

### 0:08–0:16 — Logo and slogan

**On screen:** SkyHedge logo, then the slogan exactly:

> Rain on your plans? Get paid.

**VO:**
(silence; the slogan is on screen only, and is not read later)

### 0:16–0:45 — Who it is for

**On screen:** Landing or Welcome, then the Markets tab. City pill visible. Toronto and Montreal at the top of the rain list, with the on-chain Yes price (or Settled / Trading closed). Other weather types can appear as “Not available yet” — do not hide them to make this look like a rain-only app.

**VO:**
SkyHedge is weather hedging for anyone. A farmer watching a wet week. A street vendor. An events crew. A flight team. If rain or snow would cost you money, you can get paid on the outcome, instead of just hoping the sky stays clear.

### 0:45–1:20 — The market

**On screen:** A live Toronto or Montreal mid-December row, then the open market. Settlement source visible: Environment Canada, station name, threshold in millimeters, window dates.

**VO:**
On Solana Devnet, each market is a Yes or No question on a real weather station. Will total precipitation in Toronto reach at least ten millimeters over three mid-December days? You buy Yes or No with mUSDC, at a live price from PREDICT’s pm-AMM. The pool is seeded with 400 mUSDC. The price is the pool, not a forecast.

### 1:20–1:55 — The buy

**On screen:** Protect tab. Yes/No control, mUSDC amount, quote table (trigger, Yes price, shares, max loss). Then the review sheet: You pay, You get, minimum received, fee, station, window, settlement source.

**VO:**
Open a market, pick Yes or No, and enter an amount. Before you sign, you review the exact quote — what you pay, the shares you get, the minimum you will accept, and where settlement data comes from: Environment Canada, or the National Oceanic and Atmospheric Administration, NOAA. The app re-fetches the pool so the quote you approved is the one that goes on-chain.

### 1:55–2:20 — Try it, then get paid

**On screen:** Disposable Devnet wallet funding, then a confirmed receipt. Cut to a settled position and the Collect control. If the historical demo wallet has already collected, show the saved settled-verification screen from `docs/pm-amm-web/shots/settled-verification.png` rather than a live empty Collect button.

**VO:**
A disposable Devnet wallet can fund itself, so a judge can try a trade without installing a wallet. Phantom on Devnet works too. Here is the money path. You pay mUSDC today for Yes or No shares. If you are right when the station result is in, each winning share pays one mUSDC. You Collect it in one tap.

### 2:20–2:50 — A completed payout

**On screen:** Settlement sheet for the known-outcome New York demo: NOAA, station, daily values, total 0.0 mm against a 1.0 mm threshold, outcome No, evidence hash, resolution transaction, re-check link.

**VO:**
Here is a completed example, already on Devnet. A New York market asked whether rainfall on October first and second was at least 1.0 millimeter. NOAA’s total was 0.0 millimeters. The market resolved No. The trader collected 10.089787 mUSDC. You can re-check the daily values, the evidence hash, and the settlement transaction yourself.

### 2:50–3:00 — Close

**On screen:** Brief Seeker Markets or Protect frame if Miro has approved that footage; otherwise the same `/app` flow at phone size. End on the logo. Slogan may appear on screen only — do not read it again.

**VO:**
The same product is on the Solana Seeker, through Mobile Wallet Adapter, in the existing app UI. SkyHedge does not rebuild the market maker. It uses the pm-AMM as the trading engine, and adds station-backed questions, public evidence, and a payout you can collect.

## Recording notes

- Keep total runtime at or under 3:00. If the close overruns, drop the Seeker sentence and end after the New York payout.
- Numbers in the VO must stay as written. Do not round the 10.089787 mUSDC figure, and do not invent a user count.
- If a live Yes price is on screen, it is a live pool price, not a forecast. Do not narrate it as a prediction.
- Feature freeze is Dec 1. Record from the frozen build after that date unless Miro approves a specific fix.
