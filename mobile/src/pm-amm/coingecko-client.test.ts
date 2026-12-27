import { test } from "node:test";
import assert from "node:assert/strict";
import { loadSolPrice, readProxyUrl } from "./coingecko-client.ts";

test("a missing proxy URL stays blank and a failed proxy stays offline", async () => {
  assert.equal(readProxyUrl(" https://skyhedge.app/ "), "https://skyhedge.app");
  assert.deepEqual(await loadSolPrice(""), { status: "missing", solUsd: null });
  assert.deepEqual(await loadSolPrice(undefined, async () => { throw Error("down"); }), { status: "missing", solUsd: null });
  const offline = await loadSolPrice("https://proxy.example", async () => { throw Error("down"); });
  assert.deepEqual(offline, { status: "offline", solUsd: null });
  const bad = await loadSolPrice("https://proxy.example", async () => new Response("no", { status: 502 }));
  assert.equal(bad.status, "offline");
  const ready = await loadSolPrice("https://proxy.example/", async (url) => {
    assert.equal(url, "https://proxy.example/api/coingecko");
    return new Response(JSON.stringify({ solUsd: 180, fetchedAt: 5 }), { status: 200 });
  });
  assert.deepEqual(ready, { status: "ready", solUsd: 180, fetchedAt: 5 });
});
