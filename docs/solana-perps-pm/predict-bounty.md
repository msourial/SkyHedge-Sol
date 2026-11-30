# PREDICT pm-AMM bounty — judging answers

Track: **Best use of the pm-AMM by PREDICT** ($1,000, funded). Official brief: [Perps and Prediction Markets](https://hackathons.solana.com/hackathons/perps-and-prediction-markets).

Eligibility, as published: the pm-AMM must be a core part of the product, not a side feature or a mock; working code with a public repo and a short demo. If no submission meets the bar, no winner is selected. If awarded, the prize is a $1,000 investment in the project (not a grant), plus Spark support to raise up to $25,000 on Backable.

Use these answers on the form and in the videos. Cite repo docs for every figure. Devnet only.

## Eligibility

- **Core use:** Yes/No buys, quotes, settlement collect, and public volume all go through the PREDICT pm-AMM on Solana Devnet via the official SDK 0.2.0. There is no mock AMM in the web trading path on `pm-amm-web`.
- **Public repo:** https://github.com/msourial/SkyHedge-Sol (web: PR #31 / branch `pm-amm-web`; mobile path: PR #33 / branch `seeker-pm-amm`).
- **Short demo:** the 3-minute pitch, or a tighter cut of a real Devnet buy and the already-settled New York collect. Live demo: https://skyhedge-demo.pages.dev/app (Cloudflare Pages, `pm-amm-web` build). Do not submit `https://skyhedge.app`.

## Traction (biggest weight)

**Fact, not a plan.** A live public-activity scan is implemented in `shared/pm-amm/stats.ts` and shown in `client/src/components/pm-activity.tsx`. It reads finalized Devnet history per catalog market, then excludes operator and test wallets listed in `shared/pm-amm/controlled-wallets.json`.

Committed snapshots:

- `docs/pm-amm-web/stats.devnet.json`, recorded 2026-11-10T19:53:03.541Z, after the first three catalog markets: **0 public wallets, 0 swaps, 0 mUSDC volume, 0 mUSDC fees** after exclusions (`docs/pm-amm-web/README.md`, Public activity).
- A later scan the same day at 2026-11-10T20:03:45.774Z, after mid-December expansion, across all eight catalog markets then on-chain: **0 public trader wallets, 0 swaps, 0 mUSDC volume, 0 mUSDC fees** after exclusions (`docs/pm-amm-web/README.md`, Mid-December expansion).

What those zeros mean: we have verified operator and burner trades, including a browser buy of 5 mUSDC for 9.837940 Yes shares and a completed historical collect of 10.089787 mUSDC. Those wallets are excluded on purpose so the public counters stay honest. We are not reporting them as users.

No later public snapshot is in the repo. Do not update these numbers unless a new committed scan exists.

### Plan to get real Devnet users (Dec 1–5) — labeled plan, not traction

This section is a plan. It is not current traction.

1. The **public live demo URL** is already up: https://skyhedge-demo.pages.dev/app, on Cloudflare Pages, pointed at the `pm-amm-web` build, so a visitor gets a burner wallet, faucet funds, and can complete a Yes/No buy. Keep this URL in shares; do not put this build on `skyhedge.app`. Owner: Miro for posts; Grok Bot to redeploy the Pages project after a freeze commit.
2. On launch day (Dec 1), share that URL and a 30-second how-it-works clip in the PREDICT / Spark Telegram, the hackathon channels, and on X. Ask people to make a real Devnet trade, not to watch a recording only. Owner: Miro.
3. Keep `controlled-wallets.json` as the only exclusion list. Do not remove operator wallets to inflate the board. New visitor wallets must appear in public stats automatically.
4. Optional: create the missing Montreal 25 mm market if the official faucet will fund another 400 mUSDC seed, so the Canadian set is complete (`docs/pm-amm-web/canadian-markets.md`). Owner: Miro approval, then operator script on Devnet.
5. On Dec 4 or early Dec 5, run a fresh `stats.ts` scan, commit the snapshot beside the November 10 files, and paste the new public wallet, swap, volume, and fee counts into the form. If the numbers are still zero, submit the zero. Owner: Grok Bot or Codex, after Miro says go.
6. The leaderboard will still be empty until a Montreal or Toronto market settles (those windows are mid-December, after this deadline). Do not treat an empty board as hidden traction.

## Why the pm-AMM

SkyHedge sells a binary, time-bounded weather question. The thing in the pool is an outcome token that goes to 0 or 1 when the station result is known.

- A constant-product AMM is the wrong primitive for that payoff: as expiry nears and as the price moves toward 0 or 1, liquidity and loss-versus-rebalancing work against both buyers and liquidity providers. We are not claiming a measured percentage improvement; we are choosing a mechanism designed for outcome tokens instead of one designed for ongoing two-asset trading.
- An order book would need a market maker on every city and strike we list. That is not a one-week Devnet demo we can stand up honestly.
- A parimutuel pool prices only after the pool closes, so a buyer does not get a live executable Yes/No quote.
- LMSR and related scoring rules are a different design. PREDICT already ships a Solana program, an SDK, a Devnet faucet, and a burner kit for the pm-AMM. Building on that is the point of this bounty.

What the pm-AMM makes possible here: a live quote, a single-transaction buy, a 1 mUSDC payout per winning share, and public on-chain volume we can show without running our own matching engine.

## Narrative

Weather risk hits ordinary people and small operators, not only desks. SkyHedge turns a station observation into a Yes/No market you can buy in a minute, then verify and Collect. The timing is a Solana prediction-markets hackathon with a production-grade outcome AMM already on Devnet. The story after the hackathon is the same product, more cities and weather types, and a public record of settlement — still as a weather hedge for anyone.

## Depth of integration

- Official SDK quotes and swaps in `shared/pm-amm/trading.ts` and `helpers.ts`, used by the web app and, in PR #33, by the Seeker transaction builder.
- Official burner kit and official faucet for first-time Devnet users.
- Catalog identity checks bind each listed address to creator, name, end time, and collateral mint.
- Resolver, evidence, and in-app verification are built around those same market accounts.
- Public stats and the leaderboard read pm-AMM swap history directly from chain.

This is not a badge or a one-off script around a screenshot of the pm-AMM UI.

## Product today

Works end to end on Devnet: fund, quote, buy, verify, and Collect, with a completed historical settlement already on-chain. Limits are documented in `docs/pm-amm-web/README.md`: no sell UI, no LP UI, no browser market creation, Montreal 25 mm not created, public traction after exclusions was zero as of November 10, and the Seeker path is still a draft PR.

## Standalone potential

The shared catalog and resolver can support more cities and weather types without replacing the AMM. The web burner path is a way to let new users try Devnet. The Seeker path is the same product on a Solana-native phone. After the hackathon, the next work is a public URL, real users on the existing markets, and settlement of the mid-December windows when the official data is published — not a rewrite of the market mechanism.
