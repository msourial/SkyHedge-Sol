import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { asc, count, eq, gte } from "drizzle-orm";
import { waitlistSignups } from "../../shared/schema.js";
import type { Db } from "../db";
import type { ApiRequest, ApiResponse } from "./vercel-api.js";
import { applyCorsHeaders, isCorsPreflight } from "./cors.js";
import { scheduleWaitlistTelegram, type WaitlistSignupNotice } from "./waitlist-telegram.js";
import { scheduleWaitlistEmails } from "./waitlist-email.js";
import { consumeWaitlistQuota, verifyTurnstile, type HumanCheck } from "./waitlist-guard.js";

const EMAIL_BUDGET_WINDOW_MS = 24 * 60 * 60 * 1000;

const optionalAttr = z.string().trim().max(512).optional().nullable().transform((v) => (v && v.length > 0 ? v : null));

const emailSchema = z
  .string()
  .trim()
  .min(3)
  .max(254)
  .email()
  .refine((value) => !value.includes(" "), "Email must not contain spaces");

const waitlistBodySchema = z.object({
  email: emailSchema,
  /** Honeypot — bots fill this; humans never see it. */
  company: z.string().max(200).optional().default(""),
  source: z.string().trim().max(64).optional().default("landing"),
  referrer: optionalAttr,
  utmSource: optionalAttr,
  utmMedium: optionalAttr,
  utmCampaign: optionalAttr,
  /** Cloudflare Turnstile response token. Only checked while WAITLIST_TURNSTILE_ENABLED is on. */
  turnstileToken: z.string().max(2048).optional(),
});

export type WaitlistSignupInput = {
  email: string;
  emailNormalized: string;
  source: string;
  referrer: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  ipHash: string | null;
  userAgent: string | null;
};

export type WaitlistResult = {
  ok: true;
  /** `already_subscribed` when the email was already on the list (still HTTP 200). */
  status: "subscribed" | "already_subscribed";
};

/** Internal result: adds the stored row id for a new signup. Never sent to the client. */
export type WaitlistPersistResult = WaitlistResult & { id?: string };

function sendJson(res: ApiResponse, status: number, body: unknown) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(body);
}

function headerValue(headers: ApiRequest["headers"] | undefined, name: string): string | undefined {
  if (!headers) return undefined;
  const raw = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(raw)) return raw[0];
  return typeof raw === "string" ? raw : undefined;
}

export function normalizeWaitlistEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Hash client IP with a server salt — never store or rate-limit on the raw IP. */
export function hashWaitlistIp(ip: string, salt = process.env.IP_HASH_SALT ?? ""): string {
  const material = `${salt}:${ip.trim() || "unknown"}`;
  return createHash("sha256").update(material).digest("hex");
}

export function validateWaitlistBody(body: unknown):
  | { ok: true; email: string; emailNormalized: string; source: string; referrer: string | null; utmSource: string | null; utmMedium: string | null; utmCampaign: string | null; honeypot: boolean; turnstileToken: string | undefined }
  | { ok: false; error: string; message: string } {
  const parsed = waitlistBodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return { ok: false, error: "INVALID_EMAIL", message: "Enter a valid email address." };
  }
  const emailNormalized = normalizeWaitlistEmail(parsed.data.email);
  const honeypot = Boolean(parsed.data.company?.trim());
  return {
    ok: true,
    email: parsed.data.email.trim(),
    emailNormalized,
    source: parsed.data.source || "landing",
    referrer: parsed.data.referrer ?? null,
    utmSource: parsed.data.utmSource ?? null,
    utmMedium: parsed.data.utmMedium ?? null,
    utmCampaign: parsed.data.utmCampaign ?? null,
    honeypot,
    turnstileToken: parsed.data.turnstileToken,
  };
}

/** Stable fake id for honeypot responses (no DB write). */
export function honeypotAckId(emailNormalized: string): string {
  return createHash("sha256").update(`waitlist-hp:${emailNormalized}`).digest("hex").slice(0, 32);
}

export async function persistWaitlistSignup(db: Db, input: WaitlistSignupInput): Promise<WaitlistPersistResult> {
  const existing = await db
    .select({ id: waitlistSignups.id })
    .from(waitlistSignups)
    .where(eq(waitlistSignups.emailNormalized, input.emailNormalized))
    .limit(1);
  if (existing[0]) return { ok: true, status: "already_subscribed" };

  try {
    const id = randomUUID();
    await db.insert(waitlistSignups).values({
      id,
      email: input.email,
      emailNormalized: input.emailNormalized,
      source: input.source,
      referrer: input.referrer,
      utmSource: input.utmSource,
      utmMedium: input.utmMedium,
      utmCampaign: input.utmCampaign,
      ipHash: input.ipHash,
      userAgent: input.userAgent,
    });
    return { ok: true, status: "subscribed", id };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    // Unique race: treat as already subscribed (still HTTP 200 — no error leak).
    if (/unique|duplicate/i.test(message)) return { ok: true, status: "already_subscribed" };
    throw error;
  }
}

export function extractAdminToken(headers: ApiRequest["headers"] | undefined): string | undefined {
  const bearer = headerValue(headers, "authorization");
  if (bearer?.toLowerCase().startsWith("bearer ")) {
    const token = bearer.slice(7).trim();
    if (token) return token;
  }
  const headerToken = headerValue(headers, "x-admin-token");
  return headerToken?.trim() || undefined;
}

export function isValidAdminToken(provided: string | undefined, expected = process.env.ADMIN_TOKEN): boolean {
  if (!provided || !expected || expected.length < 16) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function waitlistRowsToCsv(
  rows: Array<{
    id: string;
    email: string;
    emailNormalized: string;
    source: string;
    referrer: string | null;
    utmSource: string | null;
    utmMedium: string | null;
    utmCampaign: string | null;
    ipHash: string | null;
    userAgent: string | null;
    createdAt: Date | string;
  }>,
): string {
  const header = [
    "id",
    "email",
    "email_normalized",
    "source",
    "referrer",
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "ip_hash",
    "user_agent",
    "created_at",
  ];
  const escape = (value: string | null | undefined, text = true) => {
    let raw = value ?? "";
    // Spreadsheet formula injection: submitter-controlled text must not open as a formula.
    if (text && /^[=+\-@\t\r]/.test(raw)) raw = `'${raw}`;
    if (/[",\n\r]/.test(raw)) return `"${raw.replace(/"/g, '""')}"`;
    return raw;
  };
  const lines = [header.join(",")];
  for (const row of rows) {
    const created = row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt);
    lines.push(
      [
        escape(row.id, false),
        escape(row.email),
        escape(row.emailNormalized),
        escape(row.source),
        escape(row.referrer),
        escape(row.utmSource),
        escape(row.utmMedium),
        escape(row.utmCampaign),
        escape(row.ipHash),
        escape(row.userAgent),
        escape(created, false),
      ].join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}

/**
 * Explicit columns so the export keeps working on a database that has not run migration 0005 yet.
 * `since` (a Date) limits the export to rows created at or after it, for incremental pulls.
 */
export async function listWaitlistSignups(db: Db, since?: Date) {
  const query = db
    .select({
      id: waitlistSignups.id,
      email: waitlistSignups.email,
      emailNormalized: waitlistSignups.emailNormalized,
      source: waitlistSignups.source,
      referrer: waitlistSignups.referrer,
      utmSource: waitlistSignups.utmSource,
      utmMedium: waitlistSignups.utmMedium,
      utmCampaign: waitlistSignups.utmCampaign,
      ipHash: waitlistSignups.ipHash,
      userAgent: waitlistSignups.userAgent,
      createdAt: waitlistSignups.createdAt,
    })
    .from(waitlistSignups);
  return since
    ? query.where(gte(waitlistSignups.createdAt, since)).orderBy(asc(waitlistSignups.createdAt))
    : query.orderBy(asc(waitlistSignups.createdAt));
}

/** Parses `?since=` (ISO date or datetime). Returns undefined when absent, null when malformed. */
export function parseSinceParam(url: string | undefined): Date | undefined | null {
  try {
    const raw = new URL(url || "/", "http://localhost").searchParams.get("since");
    if (!raw) return undefined;
    const date = new Date(raw);
    return Number.isNaN(date.getTime()) ? null : date;
  } catch {
    return undefined;
  }
}

export async function countWaitlistSignups(db: Db): Promise<number> {
  const rows = await db.select({ value: count() }).from(waitlistSignups);
  return Number(rows[0]?.value ?? 0);
}

export function createWaitlistHandler(dependencies: {
  getDb: () => Db | null;
  rateLimit?: (key: string) => boolean | Promise<boolean>;
  ipHashSalt?: string;
  /** Turnstile check. Defaults to the env-driven verifier, which is a no-op while the flag is off. */
  verifyHuman?: (token: string | undefined) => Promise<HumanCheck>;
  /** Defaults to fire-and-forget Telegram + (flagged, off by default) email. Must not block or throw. */
  notifyNewSignup?: (notice: WaitlistSignupNotice) => void;
}) {
  return async function waitlistHandler(
    req: Pick<ApiRequest, "method" | "body" | "headers"> & { ip?: string },
    res: ApiResponse,
  ) {
    applyCorsHeaders(req, res);
    if (isCorsPreflight(req)) {
      return sendJson(res, 204, {});
    }
    if (req.method && req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return sendJson(res, 405, { error: "METHOD_NOT_ALLOWED", message: "Use POST." });
    }

    const ip = typeof req.ip === "string" ? req.ip : "unknown";
    const ipHash = hashWaitlistIp(ip, dependencies.ipHashSalt ?? process.env.IP_HASH_SALT ?? "");
    if (dependencies.rateLimit && !(await dependencies.rateLimit(ipHash))) {
      return sendJson(res, 429, { error: "RATE_LIMITED", message: "Too many requests; try again shortly." });
    }

    const validated = validateWaitlistBody(req.body);
    if (!validated.ok) return sendJson(res, 400, { error: validated.error, message: validated.message });

    // Silent success for honeypot fills — never store.
    if (validated.honeypot) {
      return sendJson(res, 200, { ok: true, status: "subscribed", id: honeypotAckId(validated.emailNormalized) });
    }

    const human = await (dependencies.verifyHuman ?? ((token) => verifyTurnstile(token)))(validated.turnstileToken);
    if (human === "failed") {
      return sendJson(res, 400, { error: "CAPTCHA_FAILED", message: "Verification failed. Refresh the page and try again." });
    }
    if (human === "unavailable") {
      return sendJson(res, 503, {
        error: "WAITLIST_UNAVAILABLE",
        message: "Waitlist signup is temporarily unavailable. Try again soon.",
      });
    }

    const db = dependencies.getDb();
    if (!db) {
      return sendJson(res, 503, {
        error: "WAITLIST_UNAVAILABLE",
        message: "Waitlist signup is temporarily unavailable. Try again soon.",
      });
    }

    const userAgent = headerValue(req.headers, "user-agent")?.slice(0, 512) ?? null;

    try {
      const result = await persistWaitlistSignup(db, {
        email: validated.email,
        emailNormalized: validated.emailNormalized,
        source: validated.source,
        referrer: validated.referrer,
        utmSource: validated.utmSource,
        utmMedium: validated.utmMedium,
        utmCampaign: validated.utmCampaign,
        ipHash,
        userAgent,
      });
      if (result.status === "subscribed") {
        try {
          const notify =
            dependencies.notifyNewSignup ??
            ((notice: WaitlistSignupNotice) => {
              scheduleWaitlistTelegram(notice);
              scheduleWaitlistEmails(notice);
            });
          const rowId = result.id;
          notify({
            id: rowId,
            markConfirmationSent: async () => {
              if (!rowId) return;
              await db.update(waitlistSignups).set({ confirmationSentAt: new Date() }).where(eq(waitlistSignups.id, rowId));
            },
            reserveEmailSlot: (dailyCap) =>
              consumeWaitlistQuota(db, `email:${new Date().toISOString().slice(0, 10)}`, EMAIL_BUDGET_WINDOW_MS, dailyCap),
            email: validated.emailNormalized,
            source: validated.source,
            referrer: validated.referrer,
            utmSource: validated.utmSource,
            utmMedium: validated.utmMedium,
            utmCampaign: validated.utmCampaign,
            count: () => countWaitlistSignups(db),
          });
        } catch {
          // The row is saved. A notifier bug must not fail the request.
        }
      }
      return sendJson(res, 200, { ok: result.ok, status: result.status });
    } catch {
      return sendJson(res, 503, {
        error: "WAITLIST_UNAVAILABLE",
        message: "Waitlist signup is temporarily unavailable. Try again soon.",
      });
    }
  };
}

export function createWaitlistExportHandler(dependencies: {
  getDb: () => Db | null;
  adminToken?: string;
}) {
  return async function waitlistExportHandler(
    req: Pick<ApiRequest, "method" | "headers"> & { url?: string },
    res: ApiResponse,
  ) {
    applyCorsHeaders(req, res);
    if (isCorsPreflight(req)) return sendJson(res, 204, {});
    if (req.method && req.method !== "GET") {
      res.setHeader("Allow", "GET");
      return sendJson(res, 405, { error: "METHOD_NOT_ALLOWED", message: "Use GET." });
    }

    const expected = dependencies.adminToken ?? process.env.ADMIN_TOKEN;
    if (!expected || expected.length < 16) {
      return sendJson(res, 503, { error: "ADMIN_UNCONFIGURED", message: "Admin export is not configured." });
    }
    if (!isValidAdminToken(extractAdminToken(req.headers), expected)) {
      return sendJson(res, 401, { error: "UNAUTHORIZED", message: "Admin token required." });
    }

    const db = dependencies.getDb();
    if (!db) {
      return sendJson(res, 503, { error: "WAITLIST_UNAVAILABLE", message: "Waitlist storage is unavailable." });
    }

    const since = parseSinceParam(req.url);
    if (since === null) {
      return sendJson(res, 400, { error: "INVALID_SINCE", message: "since must be an ISO date, e.g. 2026-12-01." });
    }

    try {
      const rows = await listWaitlistSignups(db, since);
      const csv = waitlistRowsToCsv(rows);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Content-Disposition", 'attachment; filename="waitlist-signups.csv"');
      res.statusCode = 200;
      res.end(csv);
      return;
    } catch {
      return sendJson(res, 503, { error: "WAITLIST_UNAVAILABLE", message: "Waitlist export failed." });
    }
  };
}

export function createWaitlistCountHandler(dependencies: {
  getDb: () => Db | null;
  adminToken?: string;
}) {
  return async function waitlistCountHandler(
    req: Pick<ApiRequest, "method" | "headers">,
    res: ApiResponse,
  ) {
    applyCorsHeaders(req, res);
    if (isCorsPreflight(req)) return sendJson(res, 204, {});
    if (req.method && req.method !== "GET") {
      res.setHeader("Allow", "GET");
      return sendJson(res, 405, { error: "METHOD_NOT_ALLOWED", message: "Use GET." });
    }

    const expected = dependencies.adminToken ?? process.env.ADMIN_TOKEN;
    if (!expected || expected.length < 16) {
      return sendJson(res, 503, { error: "ADMIN_UNCONFIGURED", message: "Admin count is not configured." });
    }
    if (!isValidAdminToken(extractAdminToken(req.headers), expected)) {
      return sendJson(res, 401, { error: "UNAUTHORIZED", message: "Admin token required." });
    }

    const db = dependencies.getDb();
    if (!db) {
      return sendJson(res, 503, { error: "WAITLIST_UNAVAILABLE", message: "Waitlist storage is unavailable." });
    }

    try {
      const total = await countWaitlistSignups(db);
      return sendJson(res, 200, { count: total });
    } catch {
      return sendJson(res, 503, { error: "WAITLIST_UNAVAILABLE", message: "Waitlist count failed." });
    }
  };
}
