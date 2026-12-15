import { waitUntil } from "@vercel/functions";
import { flagOn } from "./waitlist-guard.js";
import type { WaitlistSignupNotice } from "./waitlist-telegram.js";

/**
 * Confirmation email to the new signup + founder notification email.
 * DISABLED unless WAITLIST_EMAILS_ENABLED is on. Sent only after a brand-new row is stored
 * (never for duplicates or honeypot fills). Failures are swallowed: the signup already succeeded.
 * Provider: Resend (free tier), plain `fetch`, no SDK.
 */

const RESEND_URL = "https://api.resend.com/emails";
const EMAIL_TIMEOUT_MS = 4000;
/** Resend free tier allows 100 emails/day; two per signup (user + founder) leaves headroom. */
const DEFAULT_DAILY_SIGNUP_CAP = 45;

export type WaitlistEmailOutcome =
  | { status: "disabled" }
  | { status: "unconfigured" }
  | { status: "capped" }
  | { status: "done"; confirmation: boolean; founder: boolean };

export type WaitlistEmailOptions = {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

export function waitlistEmailsEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return flagOn(env.WAITLIST_EMAILS_ENABLED);
}

export function waitlistConfirmationEmail(opts: { replyTo?: string }): { subject: string; text: string } {
  const removal = opts.replyTo
    ? `If this wasn't you, ignore this email, or reply with "remove" and we'll delete your address.`
    : `If this wasn't you, you can ignore this email.`;
  return {
    subject: "You're on the SkyHedge waitlist",
    text: [
      "Thanks for joining the SkyHedge waitlist.",
      "",
      "We'll email you with launch and availability updates. We won't share your address.",
      "",
      removal,
      "",
      "SkyHedge",
      "https://skyhedge.app",
    ].join("\n"),
  };
}

export function waitlistFounderEmail(notice: WaitlistSignupNotice, total: string): { subject: string; text: string } {
  const utm = [notice.utmSource, notice.utmMedium, notice.utmCampaign].filter(Boolean).join("/") || "-";
  return {
    subject: `New SkyHedge waitlist signup (total ${total})`,
    text: [
      `Email: ${notice.email}`,
      `Total: ${total}`,
      `Source: ${notice.source}`,
      `UTM: ${utm}`,
      `Referrer: ${notice.referrer ?? "-"}`,
    ].join("\n"),
  };
}

async function sendResend(
  payload: Record<string, unknown>,
  idempotencyKey: string,
  apiKey: string,
  options: WaitlistEmailOptions,
): Promise<boolean> {
  try {
    const response = await (options.fetchImpl ?? fetch)(RESEND_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
        "idempotency-key": idempotencyKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(options.timeoutMs ?? EMAIL_TIMEOUT_MS),
    });
    if (!response.ok) console.info(`waitlist email status ${response.status}`);
    return response.ok;
  } catch {
    return false;
  }
}

export async function deliverWaitlistEmails(
  notice: WaitlistSignupNotice,
  options: WaitlistEmailOptions = {},
): Promise<WaitlistEmailOutcome> {
  const env = options.env ?? process.env;
  if (!waitlistEmailsEnabled(env)) return { status: "disabled" };

  const apiKey = (env.RESEND_API_KEY ?? "").trim();
  const from = (env.WAITLIST_FROM_EMAIL ?? "").trim();
  if (!apiKey || !from || !notice.id) return { status: "unconfigured" };
  const founder = (env.WAITLIST_FOUNDER_EMAIL ?? "").trim();
  const replyTo = (env.WAITLIST_REPLY_TO ?? "").trim() || undefined;

  const cap = Number(env.WAITLIST_EMAIL_DAILY_CAP) > 0 ? Number(env.WAITLIST_EMAIL_DAILY_CAP) : DEFAULT_DAILY_SIGNUP_CAP;
  try {
    if (notice.reserveEmailSlot && !(await notice.reserveEmailSlot(cap))) return { status: "capped" };
  } catch {
    return { status: "capped" };
  }

  let confirmation = false;
  let founderSent = false;

  const body = waitlistConfirmationEmail({ replyTo });
  confirmation = await sendResend(
    {
      from,
      to: [notice.email],
      subject: body.subject,
      text: body.text,
      ...(replyTo ? { reply_to: replyTo, headers: { "List-Unsubscribe": `<mailto:${replyTo}?subject=remove>` } } : {}),
    },
    `waitlist-confirm-${notice.id}`,
    apiKey,
    options,
  );
  if (confirmation) {
    try {
      await notice.markConfirmationSent?.();
    } catch {
      // Row stays unmarked; the idempotency key prevents a duplicate send on any retry.
    }
  }

  if (founder) {
    let total = "?";
    try {
      const value = await notice.count();
      if (Number.isFinite(value)) total = String(value);
    } catch {
      // Send without a count.
    }
    const note = waitlistFounderEmail(notice, total);
    founderSent = await sendResend(
      { from, to: [founder], subject: note.subject, text: note.text },
      `waitlist-founder-${notice.id}`,
      apiKey,
      options,
    );
  }

  return { status: "done", confirmation, founder: founderSent };
}

/** Starts delivery and returns immediately. No-op (no network) while the flag is off. */
export function scheduleWaitlistEmails(notice: WaitlistSignupNotice): void {
  if (!waitlistEmailsEnabled()) return;
  const task = deliverWaitlistEmails(notice).catch(() => {});
  try {
    waitUntil(task);
  } catch {
    // Local Node has no request context. The task is already running.
  }
}
