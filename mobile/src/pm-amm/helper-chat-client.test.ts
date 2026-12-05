import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { requestHelperChat, type ChatMessage } from "./helper-chat-client.ts";

const messages: ChatMessage[] = [{ role: "user", text: "Which weather markets can I trade?" }];
const json = (status: number, body: unknown) => Promise.resolve({ ok: status >= 200 && status < 300, status, json: async () => body } as Response);

test("a Gemini reply is returned without calling any other host", async () => {
  let url = "";
  const result = await requestHelperChat(messages, async (input, init) => {
    url = String(input);
    assert.equal(init?.method, "POST");
    assert.equal(JSON.parse(String(init?.body)).messages[0].text, messages[0].text);
    return json(200, { mode: "gemini", model: "gemini-3.5-flash-lite", reply: "Toronto has a 10 mm market." });
  }, "https://skyhedge.app");
  assert.equal(url, "https://skyhedge.app/api/helper/chat");
  assert.deepEqual(result, { mode: "gemini", reply: "Toronto has a 10 mm market.", trade: undefined, tradeRejected: undefined });
});

test("quota, errors, a missing function, and a bad payload fall back", async () => {
  assert.deepEqual(await requestHelperChat(messages, async () => json(429, { error: "Too many helper messages." }), "https://skyhedge.app"), { mode: "basic", reason: "quota" });
  assert.deepEqual(await requestHelperChat(messages, async () => json(404, { error: "not found" }), "https://skyhedge.app"), { mode: "basic", reason: "unavailable" });
  assert.deepEqual(await requestHelperChat(messages, async () => json(500, {}), "https://skyhedge.app"), { mode: "basic", reason: "unavailable" });
  assert.deepEqual(await requestHelperChat(messages, async () => { throw new Error("offline"); }, "https://skyhedge.app"), { mode: "basic", reason: "unavailable" });
  assert.deepEqual(await requestHelperChat(messages, async () => json(200, { mode: "basic", reason: "not-configured" }), "https://skyhedge.app"), { mode: "basic", reason: "not-configured" });
  assert.deepEqual(await requestHelperChat(messages, async () => json(200, { reply: "missing mode" }), "https://skyhedge.app"), { mode: "basic", reason: "invalid-output" });
});

test("the app source does not embed a Gemini key", () => {
  const src = readFileSync(new URL("./helper-chat-client.ts", import.meta.url), "utf8")
    + readFileSync(new URL("./HedgeHelper.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /GEMINI_API_KEY/);
  assert.doesNotMatch(src, /generativelanguage\.googleapis\.com/);
});
