import { expect } from "chai";
import {
  createWaitlistCountHandler,
  createWaitlistExportHandler,
  createWaitlistHandler,
  hashWaitlistIp,
  honeypotAckId,
  isValidAdminToken,
  normalizeWaitlistEmail,
  parseSinceParam,
  validateWaitlistBody,
  waitlistRowsToCsv,
} from "./waitlist";
import {
  deliverWaitlistTelegram,
  formatWaitlistNotifySource,
  maskWaitlistEmail,
  scheduleWaitlistTelegram,
  type WaitlistSignupNotice,
} from "./waitlist-telegram";
import { consumeWaitlistQuota, verifyTurnstile, windowStartMs } from "./waitlist-guard";
import {
  deliverWaitlistEmails,
  scheduleWaitlistEmails,
  waitlistConfirmationEmail,
  waitlistEmailsEnabled,
} from "./waitlist-email";
import type { ApiResponse } from "./vercel-api.js";

function mockRes() {
  const headers = new Map<string, string>();
  let statusCode = 200;
  let body: unknown;
  let ended: string | undefined;
  const res = {
    statusCode: 200,
    setHeader(name: string, value: string) {
      headers.set(name.toLowerCase(), value);
      return res;
    },
    status(code: number) {
      statusCode = code;
      res.statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return res;
    },
    end(payload?: string) {
      ended = payload;
      return res;
    },
  };
  return {
    res: res as unknown as ApiResponse,
    get status() {
      return statusCode;
    },
    get body() {
      return body;
    },
    get ended() {
      return ended;
    },
    get headers() {
      return headers;
    },
  };
}

describe("waitlist validation", () => {
  it("normalizes email case and whitespace", () => {
    expect(normalizeWaitlistEmail("  Alex@SkyHedge.APP ")).to.equal("alex@skyhedge.app");
  });

  it("accepts a valid email and empty honeypot", () => {
    const result = validateWaitlistBody({ email: "tester@example.com", company: "" });
    expect(result.ok).to.equal(true);
    if (!result.ok) return;
    expect(result.emailNormalized).to.equal("tester@example.com");
    expect(result.honeypot).to.equal(false);
  });

  it("parses attribution fields", () => {
    const result = validateWaitlistBody({
      email: "tester@example.com",
      referrer: "https://x.com/skyhedge",
      utmSource: "twitter",
      utmMedium: "social",
      utmCampaign: "seeker",
    });
    expect(result.ok).to.equal(true);
    if (!result.ok) return;
    expect(result.utmSource).to.equal("twitter");
    expect(result.referrer).to.equal("https://x.com/skyhedge");
  });

  it("flags honeypot fills without rejecting the request shape", () => {
    const result = validateWaitlistBody({ email: "bot@example.com", company: "Acme Spam" });
    expect(result.ok).to.equal(true);
    if (!result.ok) return;
    expect(result.honeypot).to.equal(true);
    expect(honeypotAckId(result.emailNormalized)).to.have.length(32);
  });

  it("rejects invalid emails", () => {
    const result = validateWaitlistBody({ email: "not-an-email" });
    expect(result.ok).to.equal(false);
    if (result.ok) return;
    expect(result.error).to.equal("INVALID_EMAIL");
  });
});

describe("waitlist ip hash + admin auth", () => {
  it("hashes IP with salt (never returns raw IP)", () => {
    const a = hashWaitlistIp("1.2.3.4", "salt-a");
    const b = hashWaitlistIp("1.2.3.4", "salt-b");
    expect(a).to.have.length(64);
    expect(a).to.not.equal(b);
    expect(a).to.not.include("1.2.3.4");
  });

  it("validates admin tokens with length and equality checks", () => {
    expect(isValidAdminToken("short", "short")).to.equal(false);
    expect(isValidAdminToken("correct-token-16+", "correct-token-16+")).to.equal(true);
    expect(isValidAdminToken("wrong-token-16chars", "correct-token-16+")).to.equal(false);
    expect(isValidAdminToken(undefined, "correct-token-16+")).to.equal(false);
  });

  it("renders CSV with a header row", () => {
    const csv = waitlistRowsToCsv([
      {
        id: "1",
        email: "a@b.co",
        emailNormalized: "a@b.co",
        source: "landing",
        referrer: null,
        utmSource: "x",
        utmMedium: null,
        utmCampaign: null,
        ipHash: "abc",
        userAgent: "mocha",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    ]);
    expect(csv.split("\n")[0]).to.include("email_normalized");
    expect(csv).to.include("a@b.co");
  });
});

describe("waitlist handlers", () => {
  it("accepts a valid signup", async () => {
    const inserted: unknown[] = [];
    const handler = createWaitlistHandler({
      getDb: () =>
        ({
          select: () => ({
            from: () => ({
              where: () => ({
                limit: async () => [],
              }),
            }),
          }),
          insert: () => ({
            values: async (row: unknown) => {
              inserted.push(row);
            },
          }),
        }) as never,
      ipHashSalt: "test-salt",
    });
    const out = mockRes();
    await handler(
      { method: "POST", body: { email: "new@example.com", company: "" }, headers: { "user-agent": "test" }, ip: "9.9.9.9" },
      out.res,
    );
    expect(out.status).to.equal(200);
    expect(out.body).to.deep.equal({ ok: true, status: "subscribed" });
    expect(inserted).to.have.length(1);
  });

  it("rejects invalid email with 400", async () => {
    const handler = createWaitlistHandler({ getDb: () => null });
    const out = mockRes();
    await handler({ method: "POST", body: { email: "nope" }, headers: {}, ip: "1.1.1.1" }, out.res);
    expect(out.status).to.equal(400);
    expect((out.body as { error: string }).error).to.equal("INVALID_EMAIL");
  });

  it("returns already_subscribed for duplicates without leaking an error", async () => {
    const handler = createWaitlistHandler({
      getDb: () =>
        ({
          select: () => ({
            from: () => ({
              where: () => ({
                limit: async () => [{ id: "existing" }],
              }),
            }),
          }),
          insert: () => ({
            values: async () => {
              throw new Error("should not insert");
            },
          }),
        }) as never,
    });
    const out = mockRes();
    await handler({ method: "POST", body: { email: "dup@example.com" }, headers: {}, ip: "1.1.1.1" }, out.res);
    expect(out.status).to.equal(200);
    expect(out.body).to.deep.equal({ ok: true, status: "already_subscribed" });
  });

  it("acks honeypot without writing", async () => {
    let wrote = false;
    const handler = createWaitlistHandler({
      getDb: () =>
        ({
          insert: () => ({
            values: async () => {
              wrote = true;
            },
          }),
        }) as never,
    });
    const out = mockRes();
    await handler(
      { method: "POST", body: { email: "bot@example.com", company: "Spam Co" }, headers: {}, ip: "1.1.1.1" },
      out.res,
    );
    expect(out.status).to.equal(200);
    expect((out.body as { status: string }).status).to.equal("subscribed");
    expect(wrote).to.equal(false);
  });

  it("rate limits by ip_hash key", async () => {
    const keys: string[] = [];
    const handler = createWaitlistHandler({
      getDb: () => null,
      rateLimit: (key) => {
        keys.push(key);
        return false;
      },
      ipHashSalt: "rl-salt",
    });
    const out = mockRes();
    await handler({ method: "POST", body: { email: "x@y.com" }, headers: {}, ip: "8.8.8.8" }, out.res);
    expect(out.status).to.equal(429);
    expect(keys[0]).to.equal(hashWaitlistIp("8.8.8.8", "rl-salt"));
    expect(keys[0]).to.not.equal("8.8.8.8");
  });

  it("requires admin token for export", async () => {
    const handler = createWaitlistExportHandler({
      getDb: () => ({ select: () => ({ from: () => ({ orderBy: async () => [] }) }) }) as never,
      adminToken: "admin-token-16chars",
    });
    const denied = mockRes();
    await handler({ method: "GET", headers: {} }, denied.res);
    expect(denied.status).to.equal(401);

    const allowed = mockRes();
    await handler({ method: "GET", headers: { authorization: "Bearer admin-token-16chars" } }, allowed.res);
    expect(allowed.status).to.equal(200);
    expect(allowed.ended).to.include("email_normalized");
    expect(allowed.headers.get("content-type")).to.match(/text\/csv/);
  });

  it("notifies only for a new signup and does not wait on it", async () => {
    let calls = 0;
    let finished = false;
    const handler = createWaitlistHandler({
      getDb: () =>
        ({
          select: () => ({
            from: () => ({
              where: () => ({
                limit: async () => [],
              }),
            }),
          }),
          insert: () => ({
            values: async () => {},
          }),
        }) as never,
      notifyNewSignup: () => {
        calls += 1;
        return new Promise<void>((resolve) => {
          setTimeout(() => {
            finished = true;
            resolve();
          }, 40);
        });
      },
    });
    const out = mockRes();
    await handler(
      {
        method: "POST",
        body: { email: "jane@gmail.com", utmSource: "twitter", referrer: "https://x.com/skyhedge" },
        headers: {},
        ip: "1.1.1.1",
      },
      out.res,
    );
    expect(out.status).to.equal(200);
    expect(out.body).to.deep.equal({ ok: true, status: "subscribed" });
    expect(calls).to.equal(1);
    expect(finished).to.equal(false);
  });

  it("does not notify duplicates or honeypots", async () => {
    let calls = 0;
    const duplicate = createWaitlistHandler({
      getDb: () =>
        ({
          select: () => ({
            from: () => ({
              where: () => ({
                limit: async () => [{ id: "existing" }],
              }),
            }),
          }),
        }) as never,
      notifyNewSignup: () => {
        calls += 1;
      },
    });
    const dupOut = mockRes();
    await duplicate({ method: "POST", body: { email: "dup@example.com" }, headers: {}, ip: "1.1.1.1" }, dupOut.res);
    expect(dupOut.body).to.deep.equal({ ok: true, status: "already_subscribed" });

    const honeypot = createWaitlistHandler({
      getDb: () =>
        ({
          insert: () => ({
            values: async () => {
              throw new Error("should not insert");
            },
          }),
        }) as never,
      notifyNewSignup: () => {
        calls += 1;
      },
    });
    const hpOut = mockRes();
    await honeypot(
      { method: "POST", body: { email: "bot@example.com", company: "Spam Co" }, headers: {}, ip: "1.1.1.1" },
      hpOut.res,
    );
    expect(calls).to.equal(0);
  });

  it("requires admin token for count", async () => {
    const handler = createWaitlistCountHandler({
      getDb: () =>
        ({
          select: () => ({
            from: async () => [{ value: 3 }],
          }),
        }) as never,
      adminToken: "admin-token-16chars",
    });
    const denied = mockRes();
    await handler({ method: "GET", headers: {} }, denied.res);
    expect(denied.status).to.equal(401);

    const allowed = mockRes();
    await handler({ method: "GET", headers: { "x-admin-token": "admin-token-16chars" } }, allowed.res);
    expect(allowed.status).to.equal(200);
    expect(allowed.body).to.deep.equal({ count: 3 });
  });
});

function notice(overrides: Partial<WaitlistSignupNotice> = {}): WaitlistSignupNotice {
  return {
    email: "jane@gmail.com",
    source: "landing",
    referrer: null,
    utmSource: null,
    utmMedium: null,
    utmCampaign: null,
    count: async () => 4,
    ...overrides,
  };
}

describe("waitlist telegram", () => {
  const previousToken = process.env.TELEGRAM_BOT_TOKEN;
  const previousChat = process.env.TELEGRAM_CHAT_ID;

  afterEach(() => {
    if (previousToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = previousToken;
    if (previousChat === undefined) delete process.env.TELEGRAM_CHAT_ID;
    else process.env.TELEGRAM_CHAT_ID = previousChat;
  });

  it("masks the local part and keeps the domain", () => {
    expect(maskWaitlistEmail("Jane.Doe@Gmail.com")).to.equal("j***@gmail.com");
    expect(maskWaitlistEmail("a@b.co")).to.equal("a***@b.co");
  });

  it("formats utm, then referrer, then source", () => {
    expect(
      formatWaitlistNotifySource(
        notice({ utmSource: "twitter", utmMedium: "social", utmCampaign: "seeker", referrer: "https://x.com/skyhedge" }),
      ),
    ).to.equal("twitter/social/seeker / https://x.com/skyhedge");
    expect(formatWaitlistNotifySource(notice({ referrer: "https://x.com/skyhedge" }))).to.equal("https://x.com/skyhedge");
    expect(formatWaitlistNotifySource(notice())).to.equal("landing");
  });

  it("skips silently when env vars are missing", async () => {
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
    let counted = false;
    let fetched = false;
    await deliverWaitlistTelegram(
      notice({
        count: async () => {
          counted = true;
          return 1;
        },
      }),
      {
        fetchImpl: async () => {
          fetched = true;
          return new Response(null, { status: 200 });
        },
      },
    );
    expect(counted).to.equal(false);
    expect(fetched).to.equal(false);
  });

  it("sends a masked notice and ignores Telegram failures", async () => {
    const bodies: string[] = [];
    await deliverWaitlistTelegram(notice({ utmSource: "twitter" }), {
      token: "123456:TEST",
      chatId: "99",
      fetchImpl: async (_url, init) => {
        bodies.push(String(init?.body));
        return new Response(JSON.stringify({ ok: true, result: { message_id: 7 } }), { status: 200 });
      },
    });
    expect(bodies).to.have.length(1);
    expect(bodies[0]).to.include("New SkyHedge waitlist signup: j***@gmail.com, total: 4, source: twitter");
    expect(bodies[0]).to.not.include("jane@gmail.com");

    await deliverWaitlistTelegram(notice(), {
      token: "123456:TEST",
      chatId: "99",
      fetchImpl: async () => {
        throw new Error("telegram down");
      },
    });
  });

  it("aborts Telegram after the timeout", async () => {
    const started = Date.now();
    await deliverWaitlistTelegram(notice(), {
      token: "123456:TEST",
      chatId: "99",
      timeoutMs: 40,
      fetchImpl: (_url, init) =>
        new Promise((_resolve, reject) => {
          const abort = () => reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
          if (init?.signal?.aborted) abort();
          else init?.signal?.addEventListener("abort", abort, { once: true });
        }),
    });
    expect(Date.now() - started).to.be.lessThan(1000);
  });

  it("schedules delivery without waiting for the count", async () => {
    process.env.TELEGRAM_BOT_TOKEN = "123456:TEST";
    process.env.TELEGRAM_CHAT_ID = "99";
    let release: (value: number) => void = () => {};
    const gate = new Promise<number>((resolve) => {
      release = resolve;
    });
    let fetched = false;
    const original = globalThis.fetch;
    globalThis.fetch = (async () => {
      fetched = true;
      return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { status: 200 });
    }) as typeof fetch;
    try {
      const started = Date.now();
      scheduleWaitlistTelegram(notice({ count: () => gate }));
      expect(Date.now() - started).to.be.lessThan(50);
      expect(fetched).to.equal(false);
      release(8);
      await gate;
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(fetched).to.equal(true);
    } finally {
      globalThis.fetch = original;
    }
  });
});

const dbWithNoRows = (inserted: unknown[] = []) =>
  ({
    select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }),
    insert: () => ({ values: async (row: unknown) => { inserted.push(row); } }),
    update: () => ({ set: () => ({ where: async () => {} }) }),
  }) as never;

describe("waitlist turnstile", () => {
  const on = { WAITLIST_TURNSTILE_ENABLED: "1", TURNSTILE_SECRET_KEY: "test-secret" } as NodeJS.ProcessEnv;
  const reply = (body: unknown, ok = true) => (async () => ({ ok, json: async () => body })) as unknown as typeof fetch;

  it("is a no-op with no network call while the flag is off", async () => {
    let calls = 0;
    const fetchImpl = (async () => { calls += 1; return { ok: true, json: async () => ({}) }; }) as unknown as typeof fetch;
    expect(await verifyTurnstile(undefined, { env: {}, fetchImpl })).to.equal("ok");
    expect(calls).to.equal(0);
  });

  it("fails closed when enabled without a secret, and rejects a missing token", async () => {
    expect(await verifyTurnstile("tok", { env: { WAITLIST_TURNSTILE_ENABLED: "1" } as NodeJS.ProcessEnv })).to.equal("unavailable");
    expect(await verifyTurnstile("", { env: on, fetchImpl: reply({ success: true }) })).to.equal("failed");
  });

  it("accepts a verified token and rejects an unverified one", async () => {
    let sent = "";
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      sent = String(init.body);
      return { ok: true, json: async () => ({ success: true }) };
    }) as unknown as typeof fetch;
    expect(await verifyTurnstile("good", { env: on, fetchImpl })).to.equal("ok");
    expect(sent).to.include("response=good");
    expect(await verifyTurnstile("bad", { env: on, fetchImpl: reply({ success: false }) })).to.equal("failed");
  });

  it("treats verifier outages as unavailable", async () => {
    expect(await verifyTurnstile("tok", { env: on, fetchImpl: reply({}, false) })).to.equal("unavailable");
    const boom = (async () => { throw new Error("down"); }) as unknown as typeof fetch;
    expect(await verifyTurnstile("tok", { env: on, fetchImpl: boom })).to.equal("unavailable");
  });

  it("handler refuses a failed check before touching the database", async () => {
    let touched = false;
    const handler = createWaitlistHandler({
      getDb: () => { touched = true; return dbWithNoRows(); },
      verifyHuman: async () => "failed",
    });
    const out = mockRes();
    await handler({ method: "POST", body: { email: "h@example.com", turnstileToken: "x" }, headers: {}, ip: "1.1.1.1" }, out.res);
    expect(out.status).to.equal(400);
    expect((out.body as { error: string }).error).to.equal("CAPTCHA_FAILED");
    expect(touched).to.equal(false);
  });

  it("handler returns 503 when the verifier is unavailable", async () => {
    const handler = createWaitlistHandler({ getDb: () => dbWithNoRows(), verifyHuman: async () => "unavailable" });
    const out = mockRes();
    await handler({ method: "POST", body: { email: "h@example.com" }, headers: {}, ip: "1.1.1.1" }, out.res);
    expect(out.status).to.equal(503);
  });

  it("honeypot still gets a silent ack without a Turnstile call", async () => {
    let checked = false;
    const handler = createWaitlistHandler({ getDb: () => null, verifyHuman: async () => { checked = true; return "failed"; } });
    const out = mockRes();
    await handler({ method: "POST", body: { email: "b@example.com", company: "Spam" }, headers: {}, ip: "1.1.1.1" }, out.res);
    expect(out.status).to.equal(200);
    expect(checked).to.equal(false);
  });
});

describe("waitlist durable quota", () => {
  it("counts hits in a fixed window and refuses past the max", async () => {
    let hits = 0;
    const queries: unknown[] = [];
    const db = { execute: async (q: unknown) => { queries.push(q); hits += 1; return { rows: [{ count: hits }] }; } } as never;
    expect(await consumeWaitlistQuota(db, "ip:a", 60_000, 2, 1_000)).to.equal(true);
    expect(await consumeWaitlistQuota(db, "ip:a", 60_000, 2, 2_000)).to.equal(true);
    expect(await consumeWaitlistQuota(db, "ip:a", 60_000, 2, 3_000)).to.equal(false);
  });

  it("fails open when the counter table is missing", async () => {
    const db = { execute: async () => { throw new Error('relation "waitlist_rate_limits" does not exist'); } } as never;
    expect(await consumeWaitlistQuota(db, "ip:a", 60_000, 1)).to.equal(true);
  });

  it("aligns windows to the window size", () => {
    expect(windowStartMs(125_000, 60_000)).to.equal(120_000);
  });

  it("handler awaits an async rate limiter", async () => {
    const handler = createWaitlistHandler({ getDb: () => null, rateLimit: async () => false });
    const out = mockRes();
    await handler({ method: "POST", body: { email: "x@y.com" }, headers: {}, ip: "8.8.8.8" }, out.res);
    expect(out.status).to.equal(429);
  });
});

describe("waitlist export hardening", () => {
  it("neutralizes spreadsheet formulas in submitter-controlled fields only", () => {
    const csv = waitlistRowsToCsv([
      {
        id: "-keep-id", email: "+1@x.co", emailNormalized: "+1@x.co", source: "=HYPERLINK(\"http://evil\")",
        referrer: "@SUM(1)", utmSource: null, utmMedium: null, utmCampaign: null, ipHash: null,
        userAgent: "-cmd", createdAt: "2026-01-01T00:00:00.000Z",
      },
    ]);
    expect(csv).to.include("-keep-id,");
    expect(csv).to.include("'+1@x.co");
    expect(csv).to.include("\"'=HYPERLINK(\"\"http://evil\"\")\"");
    expect(csv).to.include("'@SUM(1)");
    expect(csv).to.include("'-cmd");
  });

  it("parses since as an ISO date and flags junk", () => {
    expect(parseSinceParam("/api/waitlist?action=export")).to.equal(undefined);
    expect((parseSinceParam("/api/waitlist/export?since=2026-12-01") as Date).toISOString()).to.equal("2026-12-01T00:00:00.000Z");
    expect(parseSinceParam("/api/waitlist/export?since=nope")).to.equal(null);
  });

  it("export applies since and rejects a bad value", async () => {
    let filtered = false;
    const handler = createWaitlistExportHandler({
      getDb: () =>
        ({ select: () => ({ from: () => ({ where: () => { filtered = true; return { orderBy: async () => [] }; }, orderBy: async () => [] }) }) }) as never,
      adminToken: "admin-token-16chars",
    });
    const good = mockRes();
    await handler({ method: "GET", headers: { authorization: "Bearer admin-token-16chars" }, url: "/api/waitlist?action=export&since=2026-12-01" }, good.res);
    expect(good.status).to.equal(200);
    expect(filtered).to.equal(true);
    const bad = mockRes();
    await handler({ method: "GET", headers: { authorization: "Bearer admin-token-16chars" }, url: "/api/waitlist?action=export&since=zzz" }, bad.res);
    expect(bad.status).to.equal(400);
    const noauth = mockRes();
    await handler({ method: "GET", headers: {}, url: "/api/waitlist?action=export&since=zzz" }, noauth.res);
    expect(noauth.status).to.equal(401);
  });
});

describe("waitlist handler notice wiring", () => {
  it("gives the notifier the new row id and never leaks it to the client", async () => {
    let notice: WaitlistSignupNotice | undefined;
    const inserted: Array<{ id: string }> = [];
    const handler = createWaitlistHandler({ getDb: () => dbWithNoRows(inserted), notifyNewSignup: (n) => { notice = n; } });
    const out = mockRes();
    await handler({ method: "POST", body: { email: "wire@example.com" }, headers: {}, ip: "2.2.2.2" }, out.res);
    expect(out.body).to.deep.equal({ ok: true, status: "subscribed" });
    expect(notice?.id).to.equal(inserted[0].id);
    expect(notice?.markConfirmationSent).to.be.a("function");
    await notice?.markConfirmationSent?.();
  });
});

describe("waitlist emails (disabled by default)", () => {
  const notice = (over: Partial<WaitlistSignupNotice> = {}): WaitlistSignupNotice => ({
    id: "row-1", email: "new@example.com", source: "landing", referrer: null, utmSource: "x", utmMedium: null, utmCampaign: null,
    count: async () => 7, ...over,
  });
  const recorder = (ok = true) => {
    const calls: Array<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }> = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
      return { ok, status: ok ? 200 : 500 };
    }) as unknown as typeof fetch;
    return { calls, fetchImpl };
  };
  const live = {
    WAITLIST_EMAILS_ENABLED: "1", RESEND_API_KEY: "re_test_key", WAITLIST_FROM_EMAIL: "SkyHedge <hello@skyhedge.app>",
    WAITLIST_FOUNDER_EMAIL: "founder@example.com", WAITLIST_REPLY_TO: "hello@skyhedge.app",
  } as NodeJS.ProcessEnv;

  it("sends nothing and makes no request unless the flag is on", async () => {
    const { calls, fetchImpl } = recorder();
    expect(waitlistEmailsEnabled({})).to.equal(false);
    expect(await deliverWaitlistEmails(notice(), { env: {}, fetchImpl })).to.deep.equal({ status: "disabled" });
    expect(await deliverWaitlistEmails(notice(), { env: { ...live, WAITLIST_EMAILS_ENABLED: "0" }, fetchImpl })).to.deep.equal({ status: "disabled" });
    expect(calls).to.have.length(0);
  });

  it("scheduling is a silent no-op while disabled", () => {
    const original = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async () => { calls += 1; return { ok: true }; }) as unknown as typeof fetch;
    const had = process.env.WAITLIST_EMAILS_ENABLED;
    delete process.env.WAITLIST_EMAILS_ENABLED;
    try { scheduleWaitlistEmails(notice()); } finally { globalThis.fetch = original; if (had !== undefined) process.env.WAITLIST_EMAILS_ENABLED = had; }
    expect(calls).to.equal(0);
  });

  it("needs a key and sender even when the flag is on", async () => {
    const { calls, fetchImpl } = recorder();
    expect(await deliverWaitlistEmails(notice(), { env: { WAITLIST_EMAILS_ENABLED: "1" } as NodeJS.ProcessEnv, fetchImpl })).to.deep.equal({ status: "unconfigured" });
    expect(calls).to.have.length(0);
  });

  it("sends the confirmation, marks the row, then notifies the founder with idempotency keys", async () => {
    const { calls, fetchImpl } = recorder();
    let marked = 0;
    const out = await deliverWaitlistEmails(notice({ markConfirmationSent: async () => { marked += 1; }, reserveEmailSlot: async () => true }), { env: live, fetchImpl });
    expect(out).to.deep.equal({ status: "done", confirmation: true, founder: true });
    expect(marked).to.equal(1);
    expect(calls).to.have.length(2);
    expect(calls[0].body.to).to.deep.equal(["new@example.com"]);
    expect(calls[0].headers["idempotency-key"]).to.equal("waitlist-confirm-row-1");
    expect(calls[0].headers.authorization).to.equal("Bearer re_test_key");
    expect(calls[1].body.to).to.deep.equal(["founder@example.com"]);
    expect(calls[1].headers["idempotency-key"]).to.equal("waitlist-founder-row-1");
    expect(String(calls[1].body.text)).to.include("Total: 7");
  });

  it("does not mark the row when the provider rejects, and never throws", async () => {
    const { fetchImpl } = recorder(false);
    let marked = 0;
    const out = await deliverWaitlistEmails(notice({ markConfirmationSent: async () => { marked += 1; } }), { env: live, fetchImpl });
    expect(out).to.deep.equal({ status: "done", confirmation: false, founder: false });
    expect(marked).to.equal(0);
  });

  it("stops at the daily cap and reserves with the configured cap", async () => {
    const { calls, fetchImpl } = recorder();
    let seen = 0;
    const out = await deliverWaitlistEmails(notice({ reserveEmailSlot: async (cap) => { seen = cap; return false; } }), { env: { ...live, WAITLIST_EMAIL_DAILY_CAP: "10" }, fetchImpl });
    expect(out).to.deep.equal({ status: "capped" });
    expect(seen).to.equal(10);
    expect(calls).to.have.length(0);
  });

  it("copy never uses the word insurance and promises only updates", () => {
    const { subject, text } = waitlistConfirmationEmail({ replyTo: "hello@skyhedge.app" });
    expect(`${subject} ${text}`.toLowerCase()).to.not.include("insurance");
    expect(text).to.include("launch and availability updates");
  });
});
