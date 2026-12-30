# Short-window market runbook

Devnet only. This file does not send a transaction. Operator keys stay on Miro's Mac, in `~/.config/skyhedge-pmamm/creator.json` mode 600. Do not copy that file into the repo, a log, or a chat.

## Why this market

| | |
|---|---|
| City | New York |
| Station | `USW00094728` NY CITY CNTRL PARK |
| Peril | Rain, NOAA GHCND daily precipitation (`PRCP`) |
| Observation day | 5 Dec 2026, one local day |
| Strike | 10.0 mm (100 tenths), the same Central Park strike already used on the 8–9 Dec market |
| Trading close | `1796446799` (`2026-12-05T04:59:59Z`) |
| Observation end | `2026-12-06T05:00:00Z` |
| Seed | 400 mUSDC, the same seed as the other non-demo markets |

Trading must end before observations start. `1796446799` is one second before midnight at the start of 5 Dec in `America/New_York` (EST, UTC−5). `resolve.ts` refuses until chain time is after both the trading close and the observation end. That observation end is `2026-12-06T05:00:00Z`, before the hackathon cutoff **Tuesday 8 Dec 2026, 4:00 PM Eastern** (`2026-12-08T21:00:00Z`).

Rain is the peril this resolver can settle. Wind, heat and cold are listed the same way in `/app`, and they have no NOAA evaluator in `resolve.ts`, so a new peril would not be settleable before the cutoff without new code. The 10.0 mm figure is the existing Central Park strike, not a new forecast.

`validateSpec` requires at least 600 seconds between now and the trading close. A dry run on 4 Dec 2026 passed. A run at or after `2026-12-05T04:50:00Z` refuses to create. Do not change `endTs` to push that out: the name and the instruction expiry must stay this value.

Until `--send` writes the account into `shared/pm-amm/markets.devnet.json`, `/app` shows the plan as **Soon** (amber) with a countdown. After the close, with no catalog row, the chip is **Closed** (grey). After the catalog row exists and trading is open, the chip is **Trading open** (green). Settled and awaiting data stay grey.

## Dry run (verified, no send)

From the repo root, with no `--send`:

```bash
node --import tsx scripts/pm-amm/create.ts --short-window
```

Verified on 4 Dec 2026 on a machine with no creator wallet. Expected lines:

```text
Dry run without a local creator wallet. No balance was read and no transaction will be sent.
Dry run RAIN:USW00094728:20261205-20261205:GE100:T1796446799 400
```

On Miro's Mac the same command also prints the creator public key and the mUSDC balance, because the wallet file is present. It still does not send.

The script stops before any instruction when `--send` is absent. It does not write `markets.devnet.json` or `run.devnet.json` on a dry run.

## Create and seed (Miro's Mac only)

One operator process. Do not retry an ambiguous send. If a previous attempt is recorded, reconcile it before running again.

```bash
node --import tsx scripts/pm-amm/create.ts --short-window --send
```

This creates the market and deposits 400 mUSDC in one transaction, then appends the market address, `createdTx` and `marketId` to `shared/pm-amm/markets.devnet.json`. Commit that catalog update. The Soon card disappears once the same strike is in the catalog. If the creator mUSDC balance is under 400, or SOL is under the script's 0.036 SOL budget, the script prints `Stop` and does not send.

## Resolve later

Wait until after `2026-12-06T05:00:00Z`, and until NOAA has published an unflagged `PRCP` value for 5 Dec 2026 at `USW00094728`. Replace `<ADDRESS>` with the catalog key from the create receipt.

Dry run (prints the evaluation, does not write evidence, does not send):

```bash
node --import tsx scripts/pm-amm/resolve.ts --market <ADDRESS>
```

Send only after that evaluation shows every observation day and the outcome you expect:

```bash
node --import tsx scripts/pm-amm/resolve.ts --market <ADDRESS> --send
```

A second resolve send is refused once the receipt is logged. Missing or quality-flagged NOAA days make `resolve.ts` throw and send nothing. There is no alternate station.
