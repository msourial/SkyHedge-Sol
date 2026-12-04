# Technical walkthrough script (5 minutes max)

**Status:** Miro approved this 5-minute script.

Spoken and on-screen guide for the official technical video (limit: 5 minutes). Walk the public repo, not a slide rewrite of the pitch. Branch `pm-amm-web` now includes the Gemini chat (PR #37), the live 390px landing screens (PR #36), and the consumer /app pass (PR #38: markets first, city and weather-risk filters, share link, Central Park 5 Dec plan in `docs/pm-amm-web/short-window.md`). `seeker-pm-amm` (PR #33) is still the Mobile Wallet Adapter path. Do not open `.env` files, `~/.config/skyhedge-pmamm/`, or any key material. Do not print RPC URLs that contain API keys.

Aim to finish at or under 5:00. This cut is about 600 spoken words, leaving room for pauses and path names. If time is still tight, shorten the burner section first.

## 0:00–0:30 — What you are looking at

**On screen:** GitHub repo `msourial/SkyHedge-Sol`, branch `pm-amm-web`, then `shared/pm-amm/`.

**VO:**
This is SkyHedge on Solana Devnet. We did not write a new AMM. PREDICT’s pm-AMM is the trading engine. Our code is the weather product on top of it: a strike catalog, quotes, a station-backed resolver, and the buyer UI.

The shared core lives in `shared/pm-amm/`. `spec.ts` and the JSON catalogs on screen define each question: city, station, threshold, window, and whether settlement is NOAA or Environment Canada. Operator sends go through `scripts/pm-amm/create.ts`, `resolve.ts`, and `collect.ts`. Keys stay outside the repo.

## 0:30–1:20 — Buying on the pm-AMM

**On screen:** `shared/pm-amm/trading.ts` and `shared/pm-amm/helpers.ts`, then `client/src/lib/pm-amm.ts` and `client/src/pages/pm-amm.tsx`.

**VO:**
`trading.ts` and `helpers.ts` wrap the official SDK quotes: Yes or No, amount in, estimated shares, and a minimum out. The web app uses that shared client in `client/src/lib/pm-amm.ts` and `client/src/pages/pm-amm.tsx`.

Before a send, the app re-fetches pool state. If reserves moved or the new quote is below the reviewed minimum, the user reviews again. Signing uses a hardcoded Devnet connection. That is the integration: one shared quote path, then an SDK swap, not a mock price.

A recorded browser buy paid 5 mUSDC and received 9.837940 Yes shares, above its reviewed 9.739559-share minimum. Receipts are in `docs/pm-amm-web/browser.devnet.json`.

## 1:20–2:15 — NOAA and Environment Canada resolution

**On screen:** `shared/pm-amm/noaa.ts`, `shared/pm-amm/eccc.ts`, `shared/pm-amm/copy.ts`, `scripts/pm-amm/resolve.ts`, and a file under `shared/pm-amm/evidence/`.

**VO:**
Resolution is deterministic and source-specific. `noaa.ts` evaluates United States markets from NOAA daily rainfall, summing complete unflagged days, inclusive of the threshold. `eccc.ts` does the same for Canadian markets using Environment Canada daily total precipitation — rain plus melted snow.

`scripts/pm-amm/resolve.ts` dry-runs by default. A send is explicit. `copy.ts` is the public trust language in the app: who the resolver is, how to re-check the station link, and the missing-data rule. There is no dispute window and no void path in this build. If data is missing or flagged, settlement waits.

We already ran this end to end on a known-outcome New York market: October 1 and 2, threshold 1.0 millimeter, NOAA total 0.0, resolved No, trader collected 10.089787 mUSDC. Evidence and Explorer links are in `docs/pm-amm-web/README.md`.

## 2:15–2:50 — Burner wallets

**On screen:** `client/src/lib/pm-burner/burner.ts`, `useBurnerWallet.ts`, and `session.ts`.

**VO:**
Judges should not have to install a wallet and switch it to Devnet. The official PREDICT burner kit is under `client/src/lib/pm-burner/`. `session.ts` creates or loads the disposable wallet, requests official faucet funds when the balance is low, and records the attempt so a reload cannot loop on a refusal. One attempt per wallet per hour, locally and at the faucet. Phantom remains selectable. Creator and resolver keys never enter this flow.

## 2:50–3:50 — Public activity and the leaderboard

**On screen:** `shared/pm-amm/stats.ts`, `shared/pm-amm/controlled-wallets.json`, `shared/pm-amm/leaderboard.ts`, then `client/src/components/pm-activity.tsx` and `client/src/components/pm-leaderboard.tsx`.

**VO:**
`stats.ts` scans finalized Devnet signatures from each market’s creation receipt. It attributes SDK swaps to a wallet and direction, sums mUSDC volume and observed fees, and excludes deposits, redemptions, and failed transactions. Wallets in `controlled-wallets.json` — creator, seeder, resolver, script trader, and our verification burner — are removed before the public totals.

The “Will It Rain?” board in `leaderboard.ts` reuses that history reader. It only scores Montreal and Toronto markets. The first Yes or No buy per wallet per market is worth 10 points if that side wins, plus 5 if the buy price was under 0.30. There is no database. The board stays empty until one of those markets settles.

The committed snapshots in `docs/pm-amm-web/stats.devnet.json`, taken November 10, 2026, show zero public traders, zero swaps, zero volume, and zero fees after those exclusions. Operator trades are not counted as users.

## 3:50–5:00 — Seeker, Mobile Wallet Adapter

**On screen:** branch `seeker-pm-amm`, files `shared/pm-amm/client.ts`, `mobile/src/pm-amm/transactions.ts`, `mobile/src/pm-amm/PmAmmLine.tsx`, `shared/pm-amm/faucet.ts`, and `mobile/src/pm-amm/pending-store.ts`.

**VO:**
PR #33 is the mobile path. It keeps the existing Line UI and routes rain rows through the same shared catalog. `shared/pm-amm/client.ts` loads markets and balances for both web and mobile. `transactions.ts` builds an unsigned version-zero transaction from the SDK, re-quotes with 1 percent slippage, and signs through Mobile Wallet Adapter. A pending-send marker in `pending-store.ts` blocks a second attempt until the known signature is finalized. `faucet.ts` lets the connected wallet request official PREDICT Devnet funds.

That is the stack: official pm-AMM for trading, our resolver for weather, a burner for a one-tap Devnet demo, on-chain readers for stats, and Mobile Wallet Adapter on the Seeker.
