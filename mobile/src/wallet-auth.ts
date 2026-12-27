import { APP_IDENTITY } from "./wallet-identity.ts";

/** MWA 2.0 chain id. */
export const DEVNET_CHAIN = "solana:devnet" as const;

type AuthorizeParams = { identity: typeof APP_IDENTITY; chain: typeof DEVNET_CHAIN; auth_token?: string };
export type AuthorizingWallet<R> = { authorize(params: AuthorizeParams): Promise<R> };

/**
 * Authorize inside the signing session with one authorize() call and never a second one.
 *
 * reuseToken false (Phantom): a fresh request with no token. Phantom's legacy protocol turns a token into
 * sol_mwa_reauthorize, declines it for unverified dApps ("dApp identity is not verified"), and then never
 * answers a second request in the same session ("Timed out waiting for response with id=2").
 *
 * reuseToken true (MWA 2.0 wallets such as the Seeker's Seed Vault Wallet): authorize({ auth_token }) is the
 * documented silent reauthorization, so the person only approves the signature. If the wallet refuses it, the
 * caller must end this session and retry from a new one with reuseToken false.
 */
export async function authorizeForSigning<R>(wallet: AuthorizingWallet<R>, cachedAuthToken?: string, reuseToken = false): Promise<R> {
  if (reuseToken && cachedAuthToken) return wallet.authorize({ identity: APP_IDENTITY, chain: DEVNET_CHAIN, auth_token: cachedAuthToken });
  return wallet.authorize({ identity: APP_IDENTITY, chain: DEVNET_CHAIN });
}
