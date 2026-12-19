import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import nacl from "tweetnacl";
import { DELEGATION_PROGRAM_ID } from "@magicblock-labs/ephemeral-rollups-sdk";
import { Keypair, PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";
import { AuctionClient, type SignerWallet } from "../src/lib/client";
import { PROGRAM_ID } from "../src/lib/config";
import { baseConnection, publicTeeConnection, teeConnection } from "../src/lib/connections";

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const DEMO_DIR = resolve(process.env.DEMO_DIR ?? resolve(import.meta.dirname, "../.demo"));
export const DEMO_CONFIG = resolve(DEMO_DIR, "demo.json");
export const KEEPER_KEY = resolve(DEMO_DIR, "keeper.json");

export type DemoConfig = {
  market: string;
  baseMint: string;
  quoteMint: string;
  /** Reference price the maker quotes around, in ticks (1 tick = $0.01 per share). */
  refTicks: number;
  intervalSlots: number;
  sessionBatches: number;
  sessionStartedAt?: number;
};

export function loadKeypair(path: string) {
  const p = path.replace(/^~/, homedir());
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(p, "utf8"))));
}

export function saveKeypair(path: string, kp: Keypair) {
  writeFileSync(path, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 });
}

export const loadDemo = (): DemoConfig => JSON.parse(readFileSync(DEMO_CONFIG, "utf8"));
export const saveDemo = (c: DemoConfig) => writeFileSync(DEMO_CONFIG, JSON.stringify(c, null, 2));
export const demoExists = () => existsSync(DEMO_CONFIG) && existsSync(KEEPER_KEY);

export function walletOf(kp: Keypair): SignerWallet {
  const sign = <T extends Transaction | VersionedTransaction>(tx: T): T => {
    if (tx instanceof VersionedTransaction) tx.sign([kp]);
    else tx.partialSign(kp);
    return tx;
  };
  return {
    publicKey: kp.publicKey,
    signTransaction: async (tx) => sign(tx),
    signAllTransactions: async (txs) => txs.map(sign),
  };
}

export async function clientFor(kp: Keypair) {
  const er = await teeConnection(kp.publicKey, async (m) => nacl.sign.detached(m, kp.secretKey));
  return new AuctionClient(walletOf(kp), baseConnection(), er);
}

/**
 * Wait until the account is owned by the Delegation Program on Solana and by
 * our program on the TEE. (The devnet router answers "delegated to unknown ER
 * node" for devnet-tee accounts, so it can't be used for TEE placement.)
 */
export async function waitDelegated(pda: PublicKey, timeoutS = 30) {
  const tee = publicTeeConnection();
  for (let i = 0; i < timeoutS; i++) {
    const [b, e] = await Promise.all([
      baseConnection().getAccountInfo(pda).catch(() => null),
      tee.getAccountInfo(pda).catch(() => null),
    ]);
    if (b?.owner.equals(DELEGATION_PROGRAM_ID) && e?.owner.equals(PROGRAM_ID)) return;
    await sleep(1_000);
  }
  throw new Error(`not delegated after ${timeoutS}s: ${pda.toBase58()}`);
}

/** Wait until the account is back under our program on Solana. */
export async function waitUndelegated(pda: PublicKey, timeoutS = 60) {
  for (let i = 0; i < timeoutS; i++) {
    const b = await baseConnection().getAccountInfo(pda).catch(() => null);
    if (b?.owner.equals(PROGRAM_ID)) return;
    await sleep(1_000);
  }
  throw new Error(`not undelegated after ${timeoutS}s: ${pda.toBase58()}`);
}
