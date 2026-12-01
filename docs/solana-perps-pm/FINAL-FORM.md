# SkyHedge — official form copy-paste

Paste these answers into [the Perps and Prediction Markets form](https://hackathons.solana.com/hackathons/perps-and-prediction-markets) when it opens. Do not submit until Miro clicks submit.

**Portal status (checked Monday, Nov 30, 2026, 9:27 PM Eastern):** the event page shows the hackathon **launches Dec 1, 2026**, with **0 submissions**. The `/submit` URL still says **“Not yet open for submissions.”** Exact form field labels were not visible yet. The list below follows the official “What to submit” items on [how-it-works](https://hackathons.solana.com/how-it-works), plus the usual project name / one-liner / description text. Confirm labels and the cutoff when the form opens.

**Working deadline:** Saturday, Dec 5, 2026, 4:00 PM Eastern / 3:00 PM Central (21:00 UTC), from third-party listings and prior notes. The how-it-works page also says “14 days from launch,” which conflicts with the event’s “one week to build.” Trust the live form. Late submissions are not accepted.

Devnet only. Play money only. Do not paste secrets, private keys, RPC URLs, or API keys.

---

## Project name

SkyHedge

## One-liner

Weather hedges for anyone, as Yes/No station markets on Solana Devnet, traded on the PREDICT pm-AMM.

## Description

SkyHedge lets anyone take a weather hedge on a real station question. Pick a city and a rainfall or total-precipitation threshold, buy Yes or No with mUSDC at a live pm-AMM price, and Collect 1 mUSDC per winning share after settlement.

This entry rebuilds the trading engine on PREDICT’s pm-AMM rather than a custom pool. The product is the weather question, the station-backed resolver, and the Yes/No buying experience. The market maker is the official pm-AMM, used through the published SDK (pinned at 0.2.0 in the repo).

What is live on Solana Devnet today (branch `pm-amm-web`, draft PR #31):

- A web app at `/app` with a disposable Devnet burner wallet (official PREDICT burner kit, with a guarded funding wrapper) and optional Phantom.
- Catalog markets with 400 mUSDC seeds. Visible mid-December rain and total-precipitation markets include Toronto and Montreal (Environment Canada) and New York 25 mm and Chicago 5 mm (NOAA). Seattle and Miami mid-December markets exist on-chain but are hidden from the default list. One planned market, Montreal 25 mm, was not created because creator faucet funds ran short of another 400 mUSDC seed (`docs/pm-amm-web/canadian-markets.md`).
- Settlement by a single resolver key: NOAA daily rainfall for United States markets, Environment Canada daily total precipitation (rain plus melted snow) for Canadian markets. Public “How to verify” copy links the station, daily values, total, threshold, outcome, evidence hash, and the Devnet resolution transaction. Missing or flagged data delays settlement; there is no void or refund path in this build.
- A completed known-outcome mechanics demo: New York, October 1–2, threshold ≥ 1.0 mm, NOAA total 0.0 mm, resolved No. The trader collected 10.089787 mUSDC (`docs/pm-amm-web/README.md`).
- Public activity and a “Will It Rain?” leaderboard computed in the browser from finalized Devnet history (no database). Operator and test wallets in `shared/pm-amm/controlled-wallets.json` are excluded.
- A hedge helper on `/app`. The original path (PR #32, merged into `pm-amm-web`) is a deterministic in-browser parser: location, weather risk, dates, optional millimetre strike, and budget, then one suggested catalog trade or the closest real markets. Draft PR #37, now live on the demo, makes that helper a multi-turn chat. `POST /api/helper/chat` calls Gemini (`gemini-3.5-flash-lite` by default) with a prompt grounded in the visible catalog. The API key is a Pages secret, sent only to Google, and is never logged, returned, or bundled. The model returns structured JSON; the server rejects unknown or ended markets and budgets outside 0–1000 mUSDC. The browser quotes any accepted proposal with the same shared quote path as the ticket. “Review this trade” opens the existing review panel. Nothing trades without Confirm. If Gemini errors, hits a 429 or quota limit, returns invalid output, or the key or function is missing, the browser falls back to the deterministic parser and shows a “Basic mode” note. One Gemini call per message; no retries and no paid or alternate model. Play money on Solana Devnet only.

The same Yes/No flow is also implemented for the Solana Seeker in draft PR #33 (`seeker-pm-amm`), using Mobile Wallet Adapter and the existing Line UI. That PR is not merged. It is the mobile path for this entry, not a second product.

Devnet only. Play money only.

## Why the pm-AMM

Binary weather questions resolve to Yes or No. The tokens in the pool are outcome tokens, which go to 0 or 1 at settlement. A constant-product AMM is a poor fit for that payoff: liquidity and loss-versus-rebalancing behave badly as expiry approaches and as the price moves to the edge. An order book needs market makers on every strike. A parimutuel pool does not give a live executable price before the window closes. LMSR-style scoring is a different mechanism and is not the on-chain program we needed to ship against in this hackathon.

The PREDICT pm-AMM is an automated market maker built for outcome tokens on Solana. It gives SkyHedge a live Yes/No quote, a single-transaction buy, and a collectable 1 mUSDC payout per winning share, without us reimplementing the AMM. We use the official SDK, the official Devnet faucet, and the official burner-wallet kit, and we add the weather catalog, NOAA and Environment Canada resolution, public evidence, and the buyer UI.

## What works today

End-to-end on Devnet, on `pm-amm-web`:

- Browse live catalog markets, see the on-chain Yes price, and read public activity.
- Fund a disposable browser wallet from the official PREDICT Devnet faucet (one attempt per wallet per hour, locally and at the faucet) or connect Phantom on Devnet.
- Review a quote (amount in, estimated shares, minimum received, fee, station, window, settlement source), re-fetch pool state before send, then buy Yes or No.
- After resolution, Collect winning shares. Recorded browser buy: 5 mUSDC in, 9.837940 Yes shares received, above the reviewed 9.739559-share minimum (`docs/pm-amm-web/README.md`, `docs/pm-amm-web/browser.devnet.json`). Recorded operator buy: 5 mUSDC in, 9.762056 No shares.
- Re-check settlement evidence from the app.
- Use the `/app` hedge helper (Gemini chat when the function is available; deterministic “Basic mode” otherwise) to describe a weather hedge in plain language and open the existing review step with a suggested trade, or see the closest real markets when no exact match exists. Nothing trades without Confirm.

Not in this web build: a sell control, an LP interface, browser market creation, and the Montreal 25 mm market. Seeker trading (PR #33) works in code and has a coordinator-harness Devnet buy on record; a Miro-approved on-device recording is still outstanding.

## GitHub repo

https://github.com/msourial/SkyHedge-Sol

Web product branch: https://github.com/msourial/SkyHedge-Sol/tree/pm-amm-web

Draft PR #31 (web, this entry’s primary code): https://github.com/msourial/SkyHedge-Sol/pull/31

Draft PR #33 (Seeker / Mobile Wallet Adapter path): https://github.com/msourial/SkyHedge-Sol/pull/33

## Live demo

https://skyhedge.app/app

Backup: https://skyhedge-demo.pages.dev/app

Both are Solana Devnet, play money only.

## Pitch video (3 min max)

TBD — record after Miro approves the script in `docs/solana-perps-pm/pitch-script-3min.md`. Film from the real app at https://skyhedge.app/app (backup: https://skyhedge-demo.pages.dev/app). Do not invent footage.

## Technical video (5 min walkthrough)

TBD — record after Miro approves the script in `docs/solana-perps-pm/tech-walkthrough-5min.md`. Film from the real app and the public repo. Do not open env files, key material, or RPC URLs that contain API keys.

## Team members

Miro Sourial, founder — https://www.linkedin.com/in/msourial/

Solo builder.

## Sponsor tracks (pick up to 3)

Select **Best use of the pm-AMM by PREDICT**.

Do not select OrbitFlare unless that RPC was actually used in the demo.

## Traction (if the form or bounty asks)

As of the committed snapshots in `docs/pm-amm-web/stats.devnet.json` (November 10, 2026), public activity after excluding operator and test wallets was **0 public trader wallets, 0 swaps, 0 mUSDC volume, 0 mUSDC fees**. Verified operator and burner trades exist and are excluded on purpose. Do not invent later counts unless a new committed scan exists. See `docs/solana-perps-pm/predict-bounty.md` for the full PREDICT answers.
