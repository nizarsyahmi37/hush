/**
 * Dual connections, per the MagicBlock dev skill:
 *  - base layer: init, deposit, delegate, withdraw
 *  - router:     getDelegationStatus (which ER holds an account)
 *  - TEE ER:     everything on delegated accounts, with a wallet-signed auth token
 */
import { Connection, PublicKey } from "@solana/web3.js";
import { getAuthToken, verifyTeeRpcIntegrity } from "@magicblock-labs/ephemeral-rollups-sdk";
import { BASE_RPC, ROUTER_RPC, TEE_RPC, TEE_WS } from "./config";

export const baseConnection = () => new Connection(BASE_RPC, "confirmed");

export type DelegationStatus = {
  isDelegated: boolean;
  fqdn?: string;
  delegationRecord?: { authority: string; owner: string; delegationSlot: number; lamports: number };
};

export async function getDelegationStatus(account: PublicKey): Promise<DelegationStatus> {
  const res = await fetch(ROUTER_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getDelegationStatus", params: [account.toBase58()] }),
  });
  const body = await res.json();
  if (body.error) throw new Error(body.error.message);
  return body.result;
}

/** Resolve the TEE validator identity instead of hard-coding it (identities change). */
export async function teeValidatorIdentity(): Promise<PublicKey> {
  const res = await fetch(TEE_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getIdentity" }),
  });
  const body = await res.json();
  if (body.error) throw new Error(body.error.message);
  return new PublicKey(body.result.identity);
}

type CachedToken = { pubkey: string; token: string; expiresAt: number };
let tokenCache: CachedToken | null = null;
/** The SDK returns expiresAt in milliseconds; tolerate seconds too. */
const expSec = (t: CachedToken) => (t.expiresAt > 1e12 ? t.expiresAt / 1000 : t.expiresAt);
let attested = false;

/** True when a still-valid TEE sign-in is stored for this wallet (no prompt needed). */
export function hasStoredTeeToken(owner: PublicKey) {
  if (typeof window === "undefined") return false;
  try {
    const t = JSON.parse(window.localStorage.getItem(`ma.tee.${owner.toBase58()}`) ?? "null") as CachedToken | null;
    return !!t && expSec(t) > Date.now() / 1000 + 60;
  } catch {
    return false;
  }
}

/**
 * Authenticated connection to the Private ER. Verifies the TEE's TDX quote once
 * (this proves a genuine TDX enclave, not which code runs in it), then gets a
 * token bound to `owner` by signing the TEE's challenge.
 */
export async function teeConnection(
  owner: PublicKey,
  signMessage: (message: Uint8Array) => Promise<Uint8Array>,
): Promise<Connection> {
  if (!attested) {
    await verifyTeeRpcIntegrity(TEE_RPC); // throws on failure
    attested = true;
  }
  const now = Date.now() / 1000;
  const key = `ma.tee.${owner.toBase58()}`;
  const store = typeof window !== "undefined" ? window.localStorage : null;
  if (!tokenCache && store) {
    try {
      tokenCache = JSON.parse(store.getItem(key) ?? "null");
    } catch {
      tokenCache = null;
    }
  }
  if (!tokenCache || tokenCache.pubkey !== owner.toBase58() || expSec(tokenCache) < now + 30) {
    const { token, expiresAt } = await getAuthToken(TEE_RPC, owner, signMessage);
    tokenCache = { pubkey: owner.toBase58(), token, expiresAt };
    // Reads of your own private account only. Kept so a reload doesn't ask you to sign again.
    store?.setItem(key, JSON.stringify(tokenCache));
  }
  // Pass the string token, not the object: the TEE answers 401 InvalidToken otherwise.
  return new Connection(`${TEE_RPC}?token=${tokenCache.token}`, {
    wsEndpoint: `${TEE_WS}?token=${tokenCache.token}`,
    commitment: "confirmed",
  });
}

/**
 * Unauthenticated ER reads only see accounts without a permission (the Tape).
 * devnet-tee served token-less getAccountInfo/getSlot when this was written
 * (2026-12-21, core 2.1.3, ~100 slots per second).
 */
export const publicTeeConnection = () => new Connection(TEE_RPC, "confirmed");
