/**
 * One demo market: New York Central Park snow of at least 2 in (5.1 cm).
 * Other Soon ladders stay on screen and are not created here.
 * Dry-run unless --send is passed. This file does not load a key on the dry-run path.
 *
 * The snow trigger is a round proposal, not measured climatology.
 * thresholdTenths 51 means 5.1 cm, which displays as 2 in. Seed is 400 mUSDC. Opening price is 5000 bps.
 */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { formatStoredTrigger } from "../../shared/pm-amm/peril.ts";
import { demoMarkets, PROPOSED_WINDOW } from "../../shared/pm-amm/proposed-perils.ts";
import { marketName, validateSpec } from "../../shared/pm-amm/spec.ts";

const seedArg = process.argv.indexOf("--seed");
const SEED_MUSDC = seedArg > 0 ? Number(process.argv[seedArg + 1]) : 400;
if (!Number.isInteger(SEED_MUSDC) || SEED_MUSDC < 10 || SEED_MUSDC > 400) throw Error("Seed must be a whole number from 10 to 400 mUSDC");
const INITIAL_PRICE_BPS = 5000;

export function dryRunLines(now = Math.floor(Date.now() / 1000)): string[] {
  const lines = [
    "Demo Devnet market. Dry run. No transaction is sent.",
    "Trigger is a round proposal, not a climate study.",
    `Same pm-AMM shape as rain: station, window, threshold in the market name, initialPriceBps ${INITIAL_PRICE_BPS}, seed ${SEED_MUSDC} mUSDC.`,
    `Window ${PROPOSED_WINDOW.start} to ${PROPOSED_WINDOW.end}. Trading ends one second before station-local midnight on the start date.`,
  ];
  for (const row of demoMarkets()) {
    const spec = row.spec;
    const peril = spec.peril ?? "rain";
    if (peril === "rain") continue;
    const metric = formatStoredTrigger(false, peril, spec.thresholdTenths).label;
    const imperial = formatStoredTrigger(true, peril, spec.thresholdTenths).label;
    let gate = "ready";
    try { validateSpec(spec, now); } catch (error) { gate = error instanceof Error ? error.message : "invalid"; }
    lines.push(`${spec.city} ${peril} PROPOSED ${metric} (US display ${imperial}) ${spec.station} ${marketName(spec)} ${gate}`);
  }
  return lines;
}

async function sendProposed(): Promise<void> {
  const { wallet, client, tokenBalances, connection, readJson, saveJson, catalogPath, log, logPath, sendOnce } = await import("./operator.ts");
  const { randomBytes } = await import("node:crypto");
  const { PublicKey, ComputeBudgetProgram } = await import("@solana/web3.js");
  const { assertCatalogIdentity } = await import("../../shared/pm-amm/spec.ts");
  const { MINT } = await import("../../shared/pm-amm/trading.ts");
  const { sameStrike, creationParameters, findStrikeAttempt } = await import("../../shared/pm-amm/creation.ts");
  const { CU } = createRequire(import.meta.url)("@pm-amm/sdk") as typeof import("@pm-amm/sdk");
  const now = Math.floor(Date.now() / 1000);
  const kp = wallet();
  const sdk = client(kp);
  console.log("Creator", kp.publicKey.toBase58());
  for (const row of demoMarkets()) {
    const spec = row.spec;
    const catalog = readJson(catalogPath);
    const existing = Object.entries(catalog).find(([, entry]) => sameStrike((entry as { spec: typeof spec }).spec, spec));
    if (existing) { console.log("Already cataloged", existing[0]); continue; }
    validateSpec(spec, now);
    const name = marketName(spec);
    const label = `create:${name}`;
    if (findStrikeAttempt(log().attempts, spec) || log().attempts[label]) throw Error(`Reconcile prior create manually: ${label}`);
    if ((await tokenBalances([new PublicKey(MINT)], kp.publicKey))[0] < BigInt(SEED_MUSDC * 1e6)) {
      console.log(`Stop: insufficient funds for another ${SEED_MUSDC} mUSDC seed`);
      break;
    }
    if (await connection.getBalance(kp.publicKey) < 36_000_000) {
      console.log("Stop: creator SOL below estimated 0.036 SOL creation budget");
      break;
    }
    const marketId = Number(randomBytes(6).readUIntBE(0, 6));
    const market = sdk.marketPda(marketId);
    const initialize = await sdk.ix.initializeMarket(creationParameters(spec, marketId, kp.publicKey));
    const deposit = await sdk.ix.depositLiquidity({ signer: kp.publicKey, market, amount: SEED_MUSDC * 1e6 });
    let created: { marketId: number; marketPda: string; signature: string } | undefined;
    await sendOnce(label, async () => {
      const before = log();
      Object.assign(before.attempts[label], { marketId, marketPda: market.toBase58(), spec, seedMusdc: SEED_MUSDC });
      saveJson(logPath, before);
      const signature = await sdk.sendIxs([ComputeBudgetProgram.setComputeUnitLimit({ units: CU.HEAVY }), initialize, deposit]);
      created = { marketId, marketPda: market.toBase58(), signature };
      const saved = log();
      saved.attempts[label].result = created;
      saveJson(logPath, saved);
      return created.signature;
    });
    if (!created) throw Error("Missing creation result; reconcile manually");
    const state = await sdk.fetchMarket(new PublicKey(created.marketPda));
    if (!state) throw Error("Created market not found");
    if (state.endTs.toNumber() !== spec.endTs) throw Error(`Creation endTs drift: expected ${spec.endTs}, got ${state.endTs.toNumber()}`);
    catalog[created.marketPda] = { spec, name, creator: kp.publicKey.toBase58(), seedMusdc: SEED_MUSDC, createdTx: created.signature, marketId: created.marketId };
    assertCatalogIdentity(catalog[created.marketPda], state, MINT);
    saveJson(catalogPath, catalog);
  }
}

const isMain = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  if (process.argv.includes("--send")) await sendProposed();
  else for (const line of dryRunLines()) console.log(line);
}
