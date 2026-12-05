import { apiOrigin } from "../api-origin.ts";
import { replyInCityUnits } from "./display-units.ts";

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

/** The Pages function reads `text`, not `content`. A `content` field is a 400. */
export function helperChatPayload(messages: ChatMessage[]) {
  return { messages: messages.map((message) => ({ role: message.role, text: message.text })) };
}

/** One POST to /api/helper/chat. Hermes uses text()+JSON.parse and an AbortController timeout, not AbortSignal.timeout. Any error, quota, or bad payload becomes basic mode. No retry: a second POST could spend another model call. */
export async function requestHelperChat(messages: ChatMessage[], fetchImpl: typeof fetch = fetch, origin = apiOrigin): Promise<ChatResult> {
  const payload = helperChatPayload(messages);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetchImpl(`${origin.replace(/\/$/, "")}/api/helper/chat`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const raw = await res.text();
    let data: { mode?: string; reply?: string; trade?: ChatTrade; tradeRejected?: string; reason?: BasicReason } | null = null;
    try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
    if (!res.ok) return { mode: "basic", reason: res.status === 429 ? "quota" : "unavailable" };
    if (data?.mode === "gemini" && typeof data.reply === "string" && data.reply.trim()) {
      return { mode: "gemini", reply: replyInCityUnits(data.reply), trade: data.trade, tradeRejected: data.tradeRejected ? replyInCityUnits(data.tradeRejected) : data.tradeRejected };
    }
    if (data?.mode === "basic") return { mode: "basic", reason: data.reason ?? "unavailable" };
    return { mode: "basic", reason: "invalid-output" };
  } catch {
    return { mode: "basic", reason: "unavailable" };
  } finally {
    clearTimeout(timer);
  }
}
