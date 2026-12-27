export type ReauthSupport = "ok" | "declined";
export type StoredWalletSession = { address: string; authToken: string; walletUriBase?: string; reauth?: ReauthSupport };

const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** Restore a Devnet wallet from a stored address plus its MWA auth token. */
export function parseStoredWalletSession(raw: string | null): StoredWalletSession | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const address = typeof record.address === "string" ? record.address : "";
  const authToken = typeof record.authToken === "string" ? record.authToken : "";
  if (!ADDRESS.test(address) || authToken.length < 8 || authToken.length > 2048) return null;
  const session: StoredWalletSession = { address, authToken };
  if (typeof record.walletUriBase === "string" && record.walletUriBase.length <= 512) session.walletUriBase = record.walletUriBase;
  if (record.reauth === "ok" || record.reauth === "declined") session.reauth = record.reauth;
  return session;
}

export function serializeWalletSession(session: StoredWalletSession): string {
  return JSON.stringify(session);
}

/**
 * MWA 2.0 lets a dApp pass its stored auth_token to authorize() so the wallet skips the connect approval,
 * leaving one prompt (the signature). Phantom still runs the legacy protocol and declines that request for
 * dApps it has not verified, and then stops answering in the same session, so it keeps the connect step.
 * A wallet is only tried when it is known to accept the token or has not been probed (a new connection that
 * is not Phantom). Sessions saved before this field existed never probe.
 */
export function shouldReuseAuthToken(session: StoredWalletSession): boolean {
  if (session.reauth === "declined") return false;
  if (session.reauth === "ok") return true;
  if (!session.walletUriBase) return false;
  return !/phantom/i.test(session.walletUriBase);
}

/** Merge what a signing session learned (a rotated token, whether the wallet accepts tokens). */
export function mergeWalletSession(session: StoredWalletSession, update: Partial<StoredWalletSession>): StoredWalletSession {
  const next: StoredWalletSession = { ...session };
  if (update.authToken && update.authToken.length >= 8 && update.authToken.length <= 2048) next.authToken = update.authToken;
  if (update.walletUriBase) next.walletUriBase = update.walletUriBase;
  if (update.reauth) next.reauth = update.reauth;
  return next;
}

/**
 * Pin a later wallet prompt to the wallet that approved this session. MWA turns `baseUri` into an https
 * app link for that wallet, so Android opens it directly (Seed Vault Wallet shows its in-app bottom sheet)
 * instead of the phone's default `solana-wallet:` handler. A fresh connect passes no session, so no
 * baseUri is sent and Android picks the wallet (chooser, or the default handler). Only https bases are
 * forwarded; anything else would make the native association intent throw.
 */
export function walletAssociationConfig(session: Pick<StoredWalletSession, "walletUriBase"> | null | undefined): { baseUri: string } | undefined {
  const baseUri = session?.walletUriBase?.trim();
  if (!baseUri || !/^https:\/\//i.test(baseUri)) return undefined;
  return { baseUri };
}
