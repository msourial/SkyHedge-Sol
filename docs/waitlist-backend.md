# Waitlist backend

How skyhedge.app stores waitlist signups and how you export the list.

## How it works

1. The landing form (`WaitlistForm`) `POST`s JSON to `/api/waitlist` with `email`, honeypot field `company` (always empty for humans), `source`, optional `referrer`, and optional UTM fields from the URL.
2. The Vercel function (`api/waitlist/index.ts`) validates with zod, rejects filled honeypots with a fake success (no DB write), rate-limits by **hashed** IP (`IP_HASH_SALT` + IP → SHA-256) with a durable Postgres window (see Spam guards), optionally checks Cloudflare Turnstile, and upserts into Neon Postgres via Drizzle.
3. Duplicate emails return HTTP 200 with `{ ok: true, status: "already_subscribed" }`. The form displays an “Already on the list” state; no duplicate row is inserted.
4. Rows live in `waitlist_signups` (see `shared/schema.ts` and migrations `0002` / `0003`).
5. After a new row is saved, the function fires a Telegram message (`New SkyHedge waitlist signup: j***@gmail.com, total: N, source: …`) and returns without waiting. The email is masked. Duplicates, honeypots, and a missing `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` send nothing. Telegram errors and the 3s timeout never change the signup response.

CORS allowlist: `https://skyhedge.app`, `https://www.skyhedge.app`, `https://skyhedge.vercel.app`.

## Table

| Column | Notes |
| --- | --- |
| `id` | UUID |
| `email` | As submitted (trimmed) |
| `email_normalized` | Lowercased; **unique** |
| `source` | Default `landing` |
| `referrer` | Optional document referrer |
| `utm_source` / `utm_medium` / `utm_campaign` | Optional |
| `ip_hash` | SHA-256 hex; never raw IP |
| `user_agent` | Truncated request UA |
| `created_at` | timestamptz |
| `confirmation_sent_at` | Set when the confirmation email was accepted by the provider (migration `0005`; stays null while emails are off) |

## Env vars (Vercel → Project → Settings → Environment Variables)

Add for **Production** (and Preview if you test there):

| Variable | Required for | Description |
| --- | --- | --- |
| `DATABASE_URL` | Signups | Neon Postgres connection string |
| `ADMIN_TOKEN` | Export / count | ≥16 char random secret |
| `IP_HASH_SALT` | Rate limit + stored hash | Random salt; changing it resets rate-limit buckets and changes new `ip_hash` values |
| `TELEGRAM_BOT_TOKEN` | Signup notices | Bot API token. If either Telegram var is missing, notices are skipped |
| `TELEGRAM_CHAT_ID` | Signup notices | Chat that receives new signups. Duplicates are not sent |

Never commit real values. Generate locally, e.g.:

```bash
openssl rand -hex 32
```

## Spam guards

Layers, in the order a request meets them:

1. **Rate limit per hashed IP.** In-memory burst limit (12/min per instance) plus a durable window in Postgres (`waitlist_rate_limits`, 20 requests per 10 minutes per IP hash, shared by every serverless instance). If the table is missing or the query fails, the limiter fails open to the in-memory one, so the migration order never blocks signups.
2. **Validation** (zod, 254 chars, normalized lowercase, unique index on `email_normalized`).
3. **Honeypot** (`company`). A filled honeypot gets a normal-looking success and no write.
4. **Cloudflare Turnstile (free), OFF by default.** Set `WAITLIST_TURNSTILE_ENABLED=1`, `TURNSTILE_SECRET_KEY` (server), and `VITE_TURNSTILE_SITE_KEY` (build time, shows the widget). With the flag on and no secret, or an unreachable verifier, the API answers 503 (fail closed, retryable). A missing/failed token answers 400 `CAPTCHA_FAILED` before any database access. With the flag off there is no network call and the form is unchanged.
5. **Dedupe.** Existing email returns 200 `already_subscribed`; a race on the unique index does the same.

## Confirmation + founder email (OFF by default)

Provider: Resend free tier (100 emails/day), called with plain `fetch`. Nothing is sent, and no request is made, unless `WAITLIST_EMAILS_ENABLED` is `1`/`true` **and** `RESEND_API_KEY` + `WAITLIST_FROM_EMAIL` are set.

- Sent only after a brand-new row is stored (never duplicates or honeypot fills), after the response, via `waitUntil`. Failures are swallowed.
- Confirmation: plain text, "You're on the SkyHedge waitlist", promises launch and availability updates only. Adds `Reply-To`/`List-Unsubscribe` when `WAITLIST_REPLY_TO` is set.
- Founder notification: sent to `WAITLIST_FOUNDER_EMAIL` when set (full address, total, source, UTM, referrer). The existing masked Telegram notice is independent and unchanged.
- `Idempotency-Key` per row (`waitlist-confirm-<id>`, `waitlist-founder-<id>`) prevents a duplicate send on retries; `confirmation_sent_at` records success.
- Daily budget: `WAITLIST_EMAIL_DAILY_CAP` signups per UTC day (default 45, two emails each), tracked in `waitlist_rate_limits`.
- This is a single confirmation, not double opt-in: the address is not verified by a click. Turnstile + the rate limits are what keep it from being used to mail strangers.

To turn it on: apply migration `0005`, verify the sending domain in Resend (SPF/DKIM DNS), set the env vars in Vercel, redeploy.

## Migrations

Apply against the Neon database pointed at by `DATABASE_URL`:

```bash
# From repo root (SkyHedge-clock-in-redesign), with DATABASE_URL set:
psql "$DATABASE_URL" -f migrations/0002_waitlist_signups.sql
psql "$DATABASE_URL" -f migrations/0003_waitlist_attribution.sql
psql "$DATABASE_URL" -f migrations/0005_waitlist_workflow.sql
```

`0005` is additive and idempotent (adds `confirmation_sent_at` and the `waitlist_rate_limits` table). It is safe to apply before or after deploying this code: the export selects explicit columns, and a missing rate-limit table fails open.

`0003` uses `ADD COLUMN IF NOT EXISTS` and is safe to re-run.

Optional alternative: `npm run db:push` (drizzle-kit) if you prefer schema sync over SQL files — prefer the committed SQL for prod.

## Export the list

```bash
curl -fsSL -H "Authorization: Bearer $ADMIN_TOKEN" \
  "https://skyhedge.app/api/waitlist/export" \
  -o waitlist-signups.csv
```

Or header form:

```bash
curl -fsSL -H "x-admin-token: $ADMIN_TOKEN" \
  "https://skyhedge.app/api/waitlist/export" -o waitlist-signups.csv
```

Incremental pull (rows created at or after an ISO date or datetime):

```bash
curl -fsSL -H "Authorization: Bearer $ADMIN_TOKEN" \
  "https://skyhedge.app/api/waitlist/export?since=2026-12-01" -o waitlist-since.csv
```

CSV cells for `email`, `source`, `referrer`, UTM and `user_agent` that start with `=`, `+`, `-` or `@` are prefixed with `'` so a spreadsheet never runs them as formulas.

## Private count

```bash
curl -fsSL -H "Authorization: Bearer $ADMIN_TOKEN" \
  "https://skyhedge.app/api/waitlist/count"
# → {"count":N}
```

There is **no** public count endpoint.

## Remove the QA test signup (not run; needs Miro's OK)

Check first, then delete exactly that row:

```bash
psql "$DATABASE_URL" -c "SELECT id, email, created_at FROM waitlist_signups WHERE email_normalized = 'qa-test+waitlist@skyhedge.app';"
psql "$DATABASE_URL" -c "DELETE FROM waitlist_signups WHERE email_normalized = 'qa-test+waitlist@skyhedge.app' RETURNING id, created_at;"
```

## Local / Express

`server/routes.ts` mounts the same handlers for `POST /api/waitlist`, `GET /api/waitlist/export`, and `GET /api/waitlist/count` when you run `npm run dev` with `DATABASE_URL` set.

The built-site verification server (`node --import tsx scripts/web-preview.ts`, port 5002) loads `.env` and mounts the actual Vercel signup handler at `/api/waitlist`. It requires `DATABASE_URL` for real signups; without it, the form shows the API's unavailable message rather than a false success. Browser tests mock success/error scenarios, and also exercise invalid-email validation against the real local API without writing a row.

## Tests

```bash
npm run test:server -- --grep waitlist
```

## Vercel Hobby function budget

`/api/waitlist/export` and `/api/waitlist/count` rewrite to `/api/waitlist?action=…` so signup/export/count share one Serverless Function (Hobby limit is 12).
