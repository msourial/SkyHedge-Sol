import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mobileListedMarkets } from "../../../shared/pm-amm/client.ts";
import { budgetParam, parseShareLink, shareHedgeUrl, shareMessage } from "./share-link.ts";

const market = Object.keys(mobileListedMarkets)[0];
const wallet = "7HPLfNgikVpUso9ST3KPkorgq1eW8xrhFTLD3fUEunap";

test("share link carries market, side and budget and no wallet", () => {
  const url = shareHedgeUrl({ market, side: "yes", budget: "25.5" });
  assert.equal(url, `https://skyhedge.app/app?market=${market}&side=yes&budget=25.5`);
  assert.equal(shareHedgeUrl({ market, side: "no", budget: "0" }), `https://skyhedge.app/app?market=${market}&side=no`);
  assert.equal(budgetParam("1.234567"), "1.234567");
  assert.equal(budgetParam("1.2345678"), undefined);
  const parsed = parseShareLink(`${url}&wallet=${wallet}&owner=${wallet}&signature=abc&keypair=secret`, Object.keys(mobileListedMarkets));
  assert.deepEqual(parsed, { market, side: "yes", budget: "25.5" });
  assert.equal(JSON.stringify(parsed).includes(wallet), false);
  const message = shareMessage({ city: "New York", side: "Yes", trigger: "10 mm", window: "Dec 8–9", url, budget: "25.5" });
  assert.match(message, /New York rain hedge/);
  assert.match(shareMessage({ city: "Toronto", kind: "precipitation", side: "Yes", trigger: "10 mm", window: "Dec 14–16", url }), /Toronto precipitation hedge/);
  assert.match(message, /Solana Devnet only/);
  assert.equal(message.includes(wallet), false);
  assert.equal(message.includes("wallet"), false);
  assert.equal(parseShareLink("https://skyhedge.app/app?market=not-a-market&side=yes", Object.keys(mobileListedMarkets)), null);
  assert.equal(parseShareLink("https://example.com/app?market=" + market, [market]), null);
});

test("share module does not mention a wallet field", () => {
  const source = readFileSync(new URL("./share-link.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /insur|keypair|secret/i);
  assert.match(source, /never a wallet/);
});
