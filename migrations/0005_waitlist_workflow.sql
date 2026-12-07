-- Waitlist workflow (additive, idempotent). Safe to apply before or after deploying the code:
-- the code only touches these objects when the matching feature flag/limiter is active, and a
-- missing rate-limit table fails open to the in-memory limiter.
ALTER TABLE "waitlist_signups" ADD COLUMN IF NOT EXISTS "confirmation_sent_at" timestamp with time zone;

-- Durable fixed-window counters shared by every serverless instance (per-IP-hash signup limit,
-- daily email cap). Old windows are pruned opportunistically by the app.
CREATE TABLE IF NOT EXISTS "waitlist_rate_limits" (
	"key" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	PRIMARY KEY ("key", "window_start")
);
