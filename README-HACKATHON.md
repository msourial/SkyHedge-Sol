# SkyHedge

Weather hedging for any person or business.

Yes/No markets on a real weather station, priced live by the [PREDICT pm-AMM](https://predict-pm-amm.dev) on Solana Devnet. Buy with test mUSDC. After the station record is in, each winning share collects 1 mUSDC.

## What we built during the Solana Perps & Prediction Markets hackathon

Dates below are the author dates on `git log` for this repository.

**Already here before this hackathon.** From 13 Aug 2026 (`6f25691`) through mid-October, SkyHedge was a Solana Devnet weather app with its own Anchor program and a per-market vault. Collateral was the test token used by that program. The Solana Mobile Clock In submission was prepared 6–12 Oct 2026 (docs commits `382592a` through `6c57d9b`). That product is not what this entry trades.

**New for this hackathon, on Devnet, against the PREDICT pm-AMM.**

| Dates | Range | What landed |
|---|---|---|
| 10 Nov 2026 | `3675394` … `64a5135` | Shared Devnet rain catalog, NOAA settlement, public activity stats, five mid-December markets, Environment Canada settlement, Canadian markets, web demo |
| 10 Nov 2026 | `f7ee0be` … `8189a3d` | Seeker app trades those markets with Mobile Wallet Adapter, PREDICT faucet, and the build 13 screens (`8189a3d`, 29 Nov, is the approved Seeker look) |
| 29 Nov–6 Dec 2026 | `8189a3d` … `7afa7b0` | Seeker build 14 on the build 13 layout: quotes, share, double-send guard, imperial display, Gemini helper with on-phone fallback, round example prompts |

Draft PR #33 (`seeker-pm-amm`) is the phone path. The web app at `/app` is the same markets. Neither is merged to `main`.

Useful notes from draft PR #34 (`docs/solana-perps-pm/` on `solana-submission-pack`) are folded in here: the one-line pitch, why this AMM, what is actually live, and the PREDICT track. That pack's form answers were drafted 30 Nov 2026, before the December Seeker work.

## Why Solana, and why this AMM

The question is binary and it expires. The token in the pool goes to 0 or 1. A constant-product pool is a poor fit for that payoff. An order book needs a market maker on every city and strike. A parimutuel pool does not give a live price before the window closes.

The [PREDICT pm-AMM](https://predict-pm-amm.dev) is an automated market maker for outcome tokens on Solana. SkyHedge does not reimplement it. Integration, all Devnet, official SDK `0.2.0`:

- **Quotes** in `shared/pm-amm/trading.ts` and `shared/pm-amm/helpers.ts`
- **Buys** from the web app and from `mobile/src/pm-amm/transactions.ts` (one signature in the Seeker wallet)
- **Resolve** in `scripts/pm-amm/resolve.ts` (NOAA for US stations, Environment Canada daily totals for Canada)
- **Collect** winning shares back to mUSDC
- **Creator claim** of LP residuals and creator winning tokens (`scripts/pm-amm/creator-claim.ts`)
- **Stats** from finalized swap history in `shared/pm-amm/stats.ts`, with operator wallets excluded

## Architecture

```mermaid
flowchart LR
  person[Person or business]
  web[skyhedge.app/app]
  phone[Seeker app]
  shared[shared/pm-amm quotes and catalog]
  amm[PREDICT pm-AMM on Devnet]
  resolver[One resolver key]
  noaa[NOAA or Environment Canada]
  person --> web
  person --> phone
  web --> shared
  phone --> shared
  shared --> amm
  resolver --> noaa
  resolver --> amm
  amm --> person
```

The phone and the web both call the same quote and catalog code. The resolver reads the station record off-chain and sends the resolve transaction. Buyers collect on their own signature. No server key is in the app.

## Judge quick start

Devnet only. Test mUSDC has no real-world value.

1. Web: [https://skyhedge.app/app](https://skyhedge.app/app). A burner wallet can request PREDICT Devnet faucet funds. Phantom on Devnet also works.
2. Phone: Android APK on GitHub Releases. **Pending.** The release is not attached yet: [github.com/msourial/SkyHedge-Sol/releases](https://github.com/msourial/SkyHedge-Sol/releases).
3. Open Markets, pick a city, read the chance, and review a Yes or No quote before signing. Nothing trades until the wallet approves.

## Live Devnet facts

Rechecked **2026-12-06T00:44:42Z** with `getSignatureStatuses` on `https://api.devnet.solana.com` (context slot **529927364**). Both receipts below were `finalized`, `err: null`.

Historical New York market, 1–2 Oct 2026, threshold at least 1.0 mm. The recorded NOAA total in [docs/pm-amm-web/README.md](docs/pm-amm-web/README.md) is 0.0 mm, resolved No. That write-up also records the trader collect as **10.089787 mUSDC**. This check confirms the transactions are still finalized. It does not recompute the token amounts.

- Resolve, slot 520826180: [2gnH6ABy…Ek5Qmyi](https://explorer.solana.com/tx/2gnH6ABygsdrN2RiNyWvPEzFc2hsTPRjie5xvh5LuJdb7AkE3cLrmfp9CLDa811nP4TULYAD6T596HvMmEk5Qmyi?cluster=devnet)
- Collect, slot 520826192: [4d427Pf7…MozD2vxG](https://explorer.solana.com/tx/4d427Pf7srddY6wqFkvgTsWecSBCBBQwumBuCxXezdwy4G5Qer6uHsZdQ8Dv2BU6Vwcse7PVbpmkFmWEMozD2vxG?cluster=devnet)

The last committed public-activity scan is still the one in [docs/pm-amm-web/stats.devnet.json](docs/pm-amm-web/stats.devnet.json), taken **2026-11-10T20:03:45.774Z**. After operator wallets were excluded it recorded 0 public trader wallets, 0 swaps, 0 mUSDC volume, and 0 mUSDC fees across the catalog markets then on chain. This README does not replace that scan. A full history rescan was not run at the timestamp above.

Program used for these markets: `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`, named in `shared/pm-amm/trading.ts`.

## Honest limits

- One resolver key. Settlement is not permissionless in this build.
- Rain only on the markets that are listed now. Wind, snow, heat, and cold are not in the Devnet catalog.
- Devnet only. Test mUSDC is not real money.
- No sell control, no LP screen, and no market creation in the app.
- Public trader counts above are the 10 Nov 2026 scan, not a claim about later visitors.
