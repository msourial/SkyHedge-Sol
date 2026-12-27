import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { helperChatPayload, requestHelperChat, type ChatMessage } from "./helper-chat-client.ts";

const prompt = "Dallas heat over 100F next week, budget 20 mUSDC";
const messages: ChatMessage[] = [{ role: "user", text: prompt }];
const json = (status: number, body: unknown) => Promise.resolve({ ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) } as Response);

test("the app payload uses role and text, the shape the server accepts", () => {
  const payload = helperChatPayload(messages);
  assert.deepEqual(payload, { messages: [{ role: "user", text: prompt }] });
  assert.equal(JSON.stringify(payload).includes("content"), false);
});

test("a Gemini reply is returned without calling any other host", async () => {
  let url = "", body = "";
  const result = await requestHelperChat(messages, async (input, init) => {
    url = String(input);
    body = String(init?.body);
    assert.equal(init?.method, "POST");
    assert.equal((init?.headers as Record<string, string>)["Content-Type"], "application/json");
    assert.equal((init?.headers as Record<string, string>).Accept, "application/json");
    return json(200, { mode: "gemini", model: "gemini-3.5-flash-lite", reply: "Dallas has no heat market." });
  }, "https://skyhedge.app");
  assert.equal(url, "https://skyhedge.app/api/helper/chat");
  assert.equal(body, JSON.stringify(helperChatPayload(messages)));
  assert.deepEqual(result, { mode: "gemini", reply: "Dallas has no heat market.", trade: undefined, tradeRejected: undefined });
});

test("a Gemini reply converts US millimetre strikes before the phone shows it", async () => {
  const result = await requestHelperChat(messages, async () => json(200, {
    mode: "gemini",
    reply: "Chicago (5 mm and 10 mm) and Toronto (10 mm).",
  }), "https://skyhedge.app");
  assert.equal(result.mode, "gemini");
  if (result.mode === "gemini") assert.equal(result.reply, "Chicago (0.20 in and 0.39 in) and Toronto (10 mm).");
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
