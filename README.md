# SkyHedge

Weather hedging for any person or business: buy Yes or No on rain, wind, snow, heat or cold at real weather stations, on Solana Seeker. Devnet only.

On Devnet today, Yes and No can be bought on rain. Wind, snow, heat, and cold sit on the same peril row. New York shows one round proposal each: a 40 mph gust, 2 in of snow, a 60°F daily max, and a 25°F daily min. Toronto and Montreal keep a three-step Soon ladder. Those rows are not prices until a catalog market exists. Details are under Solana Mobile.

Long Tail hackathon (CoinGecko API + Superteam) · Seeker Mobile Apps track.

This file is the submission overview. What the Android app does today is described below and was checked against `mobile/`. Deeper notes on the Seeker pm-AMM path: [docs/seeker-pm-amm/README.md](docs/seeker-pm-amm/README.md). Other write-ups stay under [docs/](docs/).

## Download the APK

Devnet Android build for a Solana Seeker or another Android phone. See [Long Tail / Seeker](#long-tail--seeker) for the release links, checksum, and sideload steps.

## Long Tail / Seeker

SkyHedge Seeker v0.2.2, built from commit `6d74391` on this branch. Solana Devnet only, with test mUSDC.

- APK: [skyhedge-seeker-6d74391.apk](https://github.com/msourial/SkyHedge-Sol/releases/download/v0.2.2-longtail/skyhedge-seeker-6d74391.apk)
- Release page: [v0.2.2-longtail](https://github.com/msourial/SkyHedge-Sol/releases/tag/v0.2.2-longtail)
- SHA-256: `a0fd25f6db2faecd0a49ca8c42a583e365daedf7da7500f78861b21c6e3c76b8`
- New in this build: the New York (Central Park) snow of at least 2 in Devnet market is live, trading until Dec 20, 2026, 11:59 PM ET, and a wallet prompt that times out no longer blocks later sends.

### Sideload on a Seeker or Android phone

1. Download the APK on the phone, or install it from a computer with `adb install skyhedge-seeker-6d74391.apk`.
2. Optional: check the file with `sha256sum skyhedge-seeker-6d74391.apk` and compare it with the SHA-256 above.
3. Open the APK. If Android asks, allow installs from that browser or file manager.
4. Open SkyHedge. Set the phone wallet to Solana Devnet before connecting.

### CoinGecko's role

CoinGecko supplies live SOL and USDC prices in USD. The app asks the server proxy at `/api/coingecko`, which calls `/simple/price` for `solana` and `usd-coin`, and `/coins/solana/market_chart` for the SOL sparkline when `?sparkline=1` is set. The Demo API key stays on the server, and responses are cached for 45 seconds. Protect shows each strike's mUSDC price in SOL, and the Event payout converter shows amounts in mUSDC and SOL. The screen says "Prices by CoinGecko".

### How it uses Solana

- Markets run on the PREDICT pm-AMM program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` on Devnet. Yes and No are priced by the pool.
- Trades use the Devnet mUSDC mint `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`, a test token with no monetary value.
- Mobile Wallet Adapter connects a wallet on the phone and asks it to sign each trade. SkyHedge never holds the user's keys.

## Screenshots

Four slots. No screenshot files are in the repo yet.

1. Markets — city, peril, and the Devnet strikes the app lists. `<!-- SCREENSHOT_1 -->`
2. Protect — Yes or No on a rain strike. `<!-- SCREENSHOT_2 -->`
3. Wallet — Mobile Wallet Adapter connected on Devnet. `<!-- SCREENSHOT_3 -->`
4. Review — mUSDC amount on screen before the wallet signs. `<!-- SCREENSHOT_4 -->`

## CoinGecko API

The app does not call CoinGecko directly. A proxy at `/api/coingecko` calls the free Demo API (`https://api.coingecko.com/api/v3/`) with the header `x-cg-demo-api-key`. The key is the server env var `COINGECKO_DEMO_API_KEY`. It is not in the app or this repo.

The proxy allowlists `/simple/price` for `solana` and `usd-coin`, and `/coins/solana/market_chart` when `?sparkline=1` is set. Responses cache for 45 seconds. If the proxy is unset or unreachable, SOL figures are "—" and the screen says the SOL price is offline. It does not invent a rate.

On Protect, each strike shows the mUSDC price per 100 and that price and the 100 mUSDC payout in SOL. The line "Prices by CoinGecko" is on that screen. Devnet mUSDC is a test token, treated as 1 USD. The Event payout block picks New York, Toronto, or Montreal (GPS when permission is granted, otherwise the city buttons), takes a hedge amount, and shows cost and payout in mUSDC and SOL. Portfolio weather risk via CoinGecko RWA endpoints is still not built.

The app reads `COINGECKO_PROXY_URL` at build time through `mobile/app.config.js` (`extra.coingeckoProxyUrl`) and calls `{COINGECKO_PROXY_URL}/api/coingecko`. Leave it empty and the app skips the network.

### Deploy the proxy (not done from this repo)

Cloudflare Pages serves `functions/api/coingecko.ts` at `/api/coingecko`. The same handler is also `api/coingecko.ts` for the existing Vercel routes. Do not put the key in a file.

```bash
npx wrangler pages secret put COINGECKO_DEMO_API_KEY --project-name skyhedge
```

A future Cloudflare Pages deploy of this repo would serve `functions/api/coingecko.ts` at `/api/coingecko`. For the Vercel project, set the same env var; `api/coingecko.ts` is the matching route. This change does not deploy either host.

## Solana Mobile

The Expo entry is `export default function App` in `mobile/App.tsx`. After the welcome screen it renders `PmAmmLine` with Markets, Protect, and Wallet. `LegacyApp` in the same file is not the entry.

### React Native and Expo

`mobile/package.json` (`skyhedge-mobile` 0.2.1) depends on Expo ~57, React Native 0.86.3, and React 19.2.3. The Android package is `com.skyhedge.mobile`, `versionCode` 14 (`mobile/app.json`). Package `main` is `node_modules/expo/AppEntry.js`. Node.js must be 22.13.0 or newer.

### Mobile Wallet Adapter

`@solana-mobile/mobile-wallet-adapter-protocol` and `@solana-mobile/mobile-wallet-adapter-protocol-web3js` are both pinned to 2.3.0.

- Connect. `authorizeDevnetWallet` in `mobile/src/wallet.ts` calls `authorize` with chain `solana:devnet` and the SkyHedge identity (`name` SkyHedge, `uri` `https://skyhedge.app`, `icon` `favicon.svg`).
- Sign. `signAndConfirmDevnetTransaction` asks the wallet to `signAndSendTransactions`, then waits until Devnet reports that signature finalized. The app stores the public address and an auth token. It does not hold a signing key.
- Each sign sends one fresh `authorize` and does not send a cached reauthorize token (`mobile/src/wallet-auth.ts`).

### Seeker

This Android app is the Seeker client in the repo. `mobile/src/markets-catalog.ts` describes its catalogue as the Seeker app, and the welcome copy says to use a mobile wallet, including on Solana Seeker. There is no Seeker-only hardware SDK under `mobile/`. The phone wallet is reached only through Mobile Wallet Adapter.

### PREDICT pm-AMM on Devnet

`PmAmmLine` trades with `@pm-amm/sdk` 0.2.0.

- Program: `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`
- Collateral mint, labeled mUSDC in the app: `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`
- RPC: `https://api.devnet.solana.com` only. `assertDevnet` in `mobile/src/pm-amm/transactions.ts` rejects any other endpoint.

Yes is the direction `usdcToYes`. No is `usdcToNo`. Both are built with `buildSwap`. A settled winning position is collected with `buildClaimWinnings`. On-screen copy says each winning share pays 1 mUSDC. The Yes chance shown is the pool price, not a weather forecast.

Strikes come from `shared/pm-amm/markets.devnet.json`. Before a transaction is built, that catalog row is checked against the on-chain creator, name, end time, and collateral mint.

New trades use the visible catalog: rows marked hidden are omitted, and a US rain strike that is not an exact half-inch step is omitted. After that filter the listed cities are New York, Toronto, and Montreal. The New York rows are 0.5 in, 1 in, and 2 in. The catalog station is `USW00094728` (NY CITY CNTRL PARK), shown on screen as Central Park, NYC. Toronto and Montreal use Environment Canada (`"source": "eccc"`, names prefixed `PREC`): total precipitation, rain plus melted snow. The Markets list still labels those rows Rain. On screen the stations are Pearson, Toronto and Trudeau, Montreal. Other rows in the catalog file are hidden or are US rain strikes that are not an exact half-inch step, so they are not offered for a new trade. Chicago, Miami, and Seattle are in the file and do not pass that filter. Dallas and Dubai are on the city-lead list and are absent from the catalog, so they are not shown.

The city order starts with New York. The selected strike is the lowest one in the soonest window, which is the 0.5 in New York row. That is the 7 December 2026 default.

Wind, snow, heat, and cold sit on the same peril row as rain. Rain keeps a green Live chip while a catalog market is trading, and a grey Closed chip when it is not. A peril with no catalog market shows an amber Soon chip. Its ladder lists proposed triggers with "—" for chance, price, and multiple, and the note "Opens soon on Devnet". Those rows are not prices. New York shows one round proposal each: wind gust 40 mph (64.4 km/h), snow 2 in (5.1 cm), daily max 60°F (15.6°C), and daily min 25°F (−3.9°C). Toronto and Montreal keep a three-step Soon ladder in kilometres per hour, centimetres, and degrees Celsius. A visible row in `shared/pm-amm/markets.devnet.json` for that city and peril replaces the proposal and uses the chain state. Hidden rows stay out. `scripts/pm-amm/create-perils.ts` prints one demo market, New York Central Park snow of at least 2 in (5.1 cm), on the 21–23 Dec 2026 window. It does not sign unless `--send` is passed.

Protect shows the public station name. Settlement information shows the source (NOAA or Environment Canada), that station name, and the station id.

Wallet can ask the PREDICT faucet at `https://pm-amm-devnet.vercel.app/api/faucet` for test mUSDC. That response can also include Devnet SOL. A second control opens `https://faucet.solana.com/` for Devnet SOL. The PREDICT faucet can refuse. The app does not retry a refusal by itself.

The hedge helper can `POST /api/helper/chat`. The origin is `EXPO_PUBLIC_API_BASE_URL`, or `https://skyhedge.app` when that variable is unset (`mobile/src/api-origin.ts`). If the call does not return a usable reply, the phone uses its on-device rules. The model key stays on the server. A suggestion only fills the trade screen. The wallet still has to approve the transaction.

## Built since 1 December 2026

Product commits from `git log --since=2026-12-01` through 7 December 2026 are the list below. Later commits on this branch are the submission notes, the peril work, and the CoinGecko proxy described under Long Tail additions.

- Seeker screens were polished from build 13 toward build 14 (Android `versionCode` 14): amounts, perils, the protect ladder, public station names, and a single Devnet pill.
- A second buy is blocked while a previous send is still unchecked.
- Yes chance is shown to two decimal places, and the build 13 screen layout was restored.
- US strikes are shown in inches, including inside hedge-helper replies, and ended windows are hidden.
- The hedge helper sends chat in the server text field. Its wording recognizes Dallas, heat, and imperial strikes. Dallas is not a city in the visible catalog. It also labels every rain row Rain, matches the example to the city, rounds shares, shows the reply once, adds round New York prompts, and polishes the prompt, expiry labels, and the pool price note.
- The pm-AMM fixture clock in tests is frozen one day before market close.
- The `@pm-amm/sdk` 0.2.0 patch imports BN from `bn.js`.
- The round-inch New York strikes are listed.
- US non-round rain triggers are hidden, and New York defaults to 0.5 in.

### Long Tail additions (in progress)

Not in the 4–7 December commits.

- Wind, snow, heat, and cold use the same pm-AMM catalog shape as rain (station, window, threshold, Yes/No). With no Devnet market, the chip is Soon and the ladder shows proposed triggers with dashes. The creation script’s demo set is one New York snow market (2 in, 5.1 cm, 400 mUSDC seed, 5000 bps opening). It is dry-run unless `--send` is passed. It has not been run with `--send`.
- SOL conversion of the mUSDC premium next to each Protect strike, from `/api/coingecko`. The Demo API key stays on the server. An unset or offline proxy shows "—". The screen says "Prices by CoinGecko".
- Event payout asks for location, then falls back to New York, Toronto, or Montreal, and converts a hedge amount into mUSDC and SOL.
- Portfolio weather risk via the CoinGecko RWA endpoints is still not built.

## Setup and run

Scripts below are the `scripts` entries in `mobile/package.json`, plus the root `postinstall`. Node.js must be 22.13.0 or newer. Mobile Wallet Adapter is native Android code, so the run command is `npm run android` (`expo run:android`). That needs the Android SDK and a device or emulator. Further Android notes: [mobile/README.md](mobile/README.md).

```bash
cd mobile
npm install
npm run check
npm run test:mobile
npm run android
```

The root `package.json` script `postinstall` is `patch-package`. It applies `patches/@pm-amm+sdk+0.2.0.patch` to the root `node_modules` only. Metro resolves packages from `mobile/node_modules` (`mobile/metro.config.js`). The mobile package has no `postinstall`, so that root command does not patch the Android bundle.

| Script (from `mobile/`) | Command |
| --- | --- |
| `npm run start` | `expo start` |
| `npm run prebuild:android` | `expo prebuild --platform android` |
| `npm run build:apk` | `npx eas build --platform android --profile hackathon-apk` |
| `npm run build:web` | `node tools/build-web.mjs` |
| `npm run test:presentation` | presentation tests only |

`hackathon-apk` in `mobile/eas.json` is an internal APK. `npm run build:apk` uploads the app source to Expo's build service. Review that upload before running it.

The strike list is read from Devnet in the app. A local server is not required for that. Set `EXPO_PUBLIC_API_BASE_URL` only when the hedge helper should use a different origin. Do not put a NOAA token, a signing key, or a CoinGecko key in the app. Values prefixed with `EXPO_PUBLIC_` are bundled into the build.

Set the phone wallet to Solana Devnet before connecting. Shares use test mUSDC. Network fees use Devnet SOL. The Wallet tab can ask the PREDICT faucet for test mUSDC, and that response can include Devnet SOL. It also links to the Solana Devnet faucet for SOL. The PREDICT faucet has limits.

## Devnet only

This branch is a Solana Devnet app. mUSDC here is a Devnet test token and has no monetary value. There is no mainnet deployment in this submission. No usage or traction figures are stated.

## License

[MIT](LICENSE). Copyright (c) 2026 Miro Sourial.

The repo already had that license: `LICENSE`, and `"license": "MIT"` in the root `package.json`. `mobile/package.json` has no `license` field.
