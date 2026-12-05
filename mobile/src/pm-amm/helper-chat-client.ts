import { apiOrigin } from "../api-origin.ts";

/** Matches the server chat limits. The key stays on the server. */
export const MAX_MESSAGE_CHARS = 600;
export const MAX_MESSAGES = 20;
export const BASIC_NOTE = "Basic mode. The chat service did not answer, so this reply uses the on-phone rules.";

export interface ChatMessage { role: "user" | "assistant"; text: string }
export interface ChatTrade { marketId: string; address: string; side: "yes" | "no"; budget: string }
export type BasicReason = "quota" | "unavailable" | "not-configured" | "invalid-output";
export type ChatResult =
  | { mode: "gemini"; reply: string; trade?: ChatTrade; tradeRejected?: string }
  | { mode: "basic"; reason: BasicReason };

/** One POST to /api/helper/chat. Any error, quota, or bad payload becomes basic mode. */
export async function requestHelperChat(messages: ChatMessage[], fetchImpl: typeof fetch = fetch, origin = apiOrigin): Promise<ChatResult> {
  try {
    const res = await fetchImpl(`${origin.replace(/\/$/, "")}/api/helper/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages }),
    });
    if (!res.ok) return { mode: "basic", reason: res.status === 429 ? "quota" : "unavailable" };
    const data = await res.json() as { mode?: string; reply?: string; trade?: ChatTrade; tradeRejected?: string; reason?: BasicReason };
    if (data.mode === "gemini" && typeof data.reply === "string" && data.reply.trim()) {
      return { mode: "gemini", reply: data.reply, trade: data.trade, tradeRejected: data.tradeRejected };
    }
    if (data.mode === "basic") return { mode: "basic", reason: data.reason ?? "unavailable" };
    return { mode: "basic", reason: "invalid-output" };
  } catch {
    return { mode: "basic", reason: "unavailable" };
  }
}
