import type { IncomingMessage, ServerResponse } from "node:http";
import { createDb } from "../../server/db.js";
import {
  createWaitlistCountHandler,
  createWaitlistExportHandler,
  createWaitlistHandler,
} from "../../server/services/waitlist.js";
import { consumeWaitlistQuota } from "../../server/services/waitlist-guard.js";
import type { ApiRequest, ApiResponse } from "../../server/services/vercel-api.js";

const hits = new Map<string, { count: number; resetAt: number }>();

function rateLimit(key: string, windowMs = 60_000, max = 12): boolean {
  const now = Date.now();
  const current = hits.get(key);
  if (!current || current.resetAt <= now) {
    hits.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= max) return false;
  current.count += 1;
  return true;
}

// Per hashed IP: a cheap in-memory burst limit, then a durable Postgres window shared by every instance.
const DURABLE_WINDOW_MS = 10 * 60_000;
const DURABLE_MAX = 20;

const subscribe = createWaitlistHandler({
  getDb: () => createDb(),
  rateLimit: async (key) => {
    if (!rateLimit(key)) return false;
    const db = createDb();
    return db ? consumeWaitlistQuota(db, `ip:${key}`, DURABLE_WINDOW_MS, DURABLE_MAX) : true;
  },
});
const exportHandler = createWaitlistExportHandler({ getDb: () => createDb() });
const countHandler = createWaitlistCountHandler({ getDb: () => createDb() });

async function readJsonBody(req: IncomingMessage & { body?: unknown }): Promise<unknown> {
  if (req.body !== undefined) return req.body;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return {};
  }
}

function waitlistAction(req: IncomingMessage): "subscribe" | "export" | "count" {
  try {
    const url = new URL(req.url || "/", "http://localhost");
    const action = url.searchParams.get("action");
    if (action === "export" || action === "count") return action;
    const path = url.pathname.replace(/\/+$/, "");
    if (path.endsWith("/export")) return "export";
    if (path.endsWith("/count")) return "count";
  } catch {
    /* fall through */
  }
  return "subscribe";
}

export default async function waitlist(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  const action = waitlistAction(req);
  if (action === "export") return exportHandler(req, res as ApiResponse);
  if (action === "count") return countHandler(req, res as ApiResponse);

  const body = await readJsonBody(req);
  const apiReq = req as ApiRequest & { ip?: string };
  apiReq.body = body;
  const forwarded =
    typeof req.headers["x-forwarded-for"] === "string"
      ? req.headers["x-forwarded-for"].split(",")[0]?.trim()
      : undefined;
  apiReq.ip = forwarded || req.socket?.remoteAddress || "unknown";
  return subscribe(apiReq, res as ApiResponse);
}
