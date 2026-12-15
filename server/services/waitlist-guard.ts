import { sql } from "drizzle-orm";
import type { Db } from "../db";

/**
 * Spam guards for the waitlist:
 * - Cloudflare Turnstile (free), opt-in via WAITLIST_TURNSTILE_ENABLED + TURNSTILE_SECRET_KEY
 * - durable fixed-window counters in Postgres (shared across serverless instances)
 */

export type HumanCheck = "ok" | "failed" | "unavailable";

const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export function flagOn(value: string | undefined): boolean {
  return ["1", "true", "yes", "on"].includes((value ?? "").trim().toLowerCase());
}

export function isTurnstileEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return flagOn(env.WAITLIST_TURNSTILE_ENABLED);
}

/**
 * Verifies a Turnstile token server-side. Returns "ok" without any network call when the flag is off.
 * With the flag on, a missing secret or an unreachable verifier is "unavailable" (fail closed, retryable),
 * and a missing/rejected token is "failed".
 */
export async function verifyTurnstile(
  token: string | undefined,
  options: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<HumanCheck> {
  const env = options.env ?? process.env;
  if (!isTurnstileEnabled(env)) return "ok";
  const secret = (env.TURNSTILE_SECRET_KEY ?? "").trim();
  if (!secret) return "unavailable";
  const response = (token ?? "").trim();
  if (!response) return "failed";
  try {
    const result = await (options.fetchImpl ?? fetch)(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response }).toString(),
      signal: AbortSignal.timeout(options.timeoutMs ?? 3000),
    });
    if (!result.ok) return "unavailable";
    const payload = (await result.json()) as { success?: boolean };
    return payload.success === true ? "ok" : "failed";
  } catch {
    return "unavailable";
  }
}

/** Start of the fixed window containing `nowMs`. */
export function windowStartMs(nowMs: number, windowMs: number): number {
  return Math.floor(nowMs / windowMs) * windowMs;
}

/**
 * Adds one hit to a durable fixed-window counter and says whether it is still within `max`.
 * Fails open (returns true) when the counter table is missing or the query fails, so a bad
 * migration state never blocks signups; the in-memory limiter still applies in that case.
 */
export async function consumeWaitlistQuota(
  db: Db,
  key: string,
  windowMs: number,
  max: number,
  nowMs = Date.now(),
): Promise<boolean> {
  try {
    const start = new Date(windowStartMs(nowMs, windowMs)).toISOString();
    const result = await db.execute(sql`
      INSERT INTO waitlist_rate_limits (key, window_start, count)
      VALUES (${key}, ${start}::timestamptz, 1)
      ON CONFLICT (key, window_start)
      DO UPDATE SET count = waitlist_rate_limits.count + 1
      RETURNING count
    `);
    const rows = (result as { rows?: Array<{ count?: number | string }> }).rows ?? [];
    const hits = Number(rows[0]?.count ?? 1);
    if (Math.random() < 0.02) {
      // Opportunistic cleanup keeps the table tiny without a cron.
      const cutoff = new Date(nowMs - 2 * 24 * 60 * 60 * 1000).toISOString();
      void db.execute(sql`DELETE FROM waitlist_rate_limits WHERE window_start < ${cutoff}::timestamptz`).catch(() => {});
    }
    return hits <= max;
  } catch {
    return true;
  }
}
