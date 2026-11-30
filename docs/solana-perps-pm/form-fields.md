# Solana Perps & Prediction Markets — form fields (draft)

Draft answers for the official submission form at [hackathons.solana.com](https://hackathons.solana.com/hackathons/perps-and-prediction-markets). As of Sunday, Nov 29, 2026, the portal still shows “Not yet open for submissions.” Confirm field names and the exact deadline when it opens on Dec 1. Working deadline used here: Saturday, Dec 5, 2026, 4:00 PM Eastern / 3:00 PM Central (21:00 UTC, per third-party listings and prior notes). Late submissions are not accepted.

All figures below are from repo docs or recorded Devnet receipts, cited in place. Nothing here is Mainnet. Do not paste secrets, private keys, or RPC API keys into the form.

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
- A deterministic hedge helper on `/app`, merged from PR #32 into `pm-amm-web` (`af13148`, Sunday, Nov 29, 2026, 10:29 PM Eastern). It parses a location, weather risk, dates, optional millimetre strike, and budget in the browser, then suggests one visible catalog trade or the closest real markets. It does not call an AI service and does not need an API key. The user still confirms in the existing review step.

The same Yes/No flow is also implemented for the Solana Seeker in draft PR #33 (`seeker-pm-amm`), using Mobile Wallet Adapter and the existing Line UI. That PR is not merged. It is the mobile path for this entry, not a second product.

Devnet only. `skyhedge.app` is the existing production site on an older branch and is not this demo.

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
- Use the deterministic hedge helper on `/app` to describe a weather hedge in plain language and open the existing review step with a suggested trade, or see the closest real markets when no exact match exists.

Not in this web build: a sell control, an LP interface, browser market creation, and the Montreal 25 mm market. Seeker trading (PR #33) works in code and has a coordinator-harness Devnet buy on record; a Miro-approved on-device recording is still outstanding.

## Tech stack

- Solana Devnet; PREDICT pm-AMM program via the official TypeScript SDK 0.2.0
- Web: Vite, React, official burner kit plus Phantom wallet adapter
- Shared TypeScript: `shared/pm-amm/` (catalog, quotes, NOAA and Environment Canada evaluators, stats, leaderboard)
- Operator scripts: `scripts/pm-amm/` (create, resolve, collect, verify), with keys kept outside the repo
- Mobile path (PR #33): existing Expo/React Native Line UI, Mobile Wallet Adapter, `mobile/src/pm-amm/transactions.ts`
- Settlement data: NOAA GHCN daily rainfall; Environment Canada daily climate totals
- Hosting for the web demo: Cloudflare Pages project `skyhedge-demo` at https://skyhedge-demo.pages.dev (and `/app`). This is the judge-facing Devnet demo, not production, and not `skyhedge.app`.

## Links

- GitHub repo (public): https://github.com/msourial/SkyHedge-Sol
- Web product branch: https://github.com/msourial/SkyHedge-Sol/tree/pm-amm-web
- Draft PR #31 (web, this entry’s primary code): https://github.com/msourial/SkyHedge-Sol/pull/31
- Draft PR #33 (Seeker / Mobile Wallet Adapter path): https://github.com/msourial/SkyHedge-Sol/pull/33
- Spike PR #30 (do not merge; feasibility record): https://github.com/msourial/SkyHedge-Sol/pull/30
- Live demo URL: https://skyhedge-demo.pages.dev/app — public Cloudflare Pages demo of the `pm-amm-web` build, including the deterministic hedge helper. Do not submit `https://skyhedge.app` (production, older engine).
- Pitch video: **TBD** (script in `pitch-script-3min.md`; record after Miro approves the script)
- Technical video: **TBD** (script in `tech-walkthrough-5min.md`)
- This pack: `docs/solana-perps-pm/` on branch `solana-submission-pack`

## Team

- Miro Sourial, founder — https://www.linkedin.com/in/msourial/

## Sponsor tracks

Select **Best use of the pm-AMM by PREDICT**.

Do not select OrbitFlare unless that RPC was actually used in the demo. The `/app` client currently uses the public Solana Devnet RPC. Do not paste any RPC URL or API key into the form.
