/**
 * Keeper + maker for the demo market, as one stateless "tick".
 *
 * Everything it needs is read from chain each time, so it can run from a cron
 * (cron-job.org -> /api/keeper every minute) or in a loop (scripts/maker-bot.ts).
 *
 * Keeper: keeps sessions running. When a session's last batch has cleared it
 * force-claims every trader's leftover orders into their own accounts, commits
 * and undelegates the scrubbed book, reopens it, tops up its rent, delegates it
 * again and starts the next session. It never reads the sealed book.
 *
 * Maker: keeps one bid and one ask resting around a simulated reference price.
 * Its orders are sealed like everyone else's.
 */
import type { BorshInstructionCoder } from "@coral-xyz/anchor";
import { DELEGATION_PROGRAM_ID } from "@magicblock-labs/ephemeral-rollups-sdk";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import {
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  VersionedTransaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import nacl from "tweetnacl";
import { AuctionClient, fetchTape, type SignerWallet } from "./client";
import { PROGRAM_ID } from "./config";
import { baseConnection, publicTeeConnection, teeConnection, teeValidatorIdentity } from "./connections";
import { bookPda, traderPda } from "./pdas";

export type KeeperConfig = {
  market: PublicKey;
  /** Reference price the maker drifts around, in ticks. */
  refTicks: number;
  intervalSlots: number;
  sessionBatches: number;
  /** Maker order lifetime in batches (~seconds). Must outlast the gap between ticks. */
  ttlBatches: number;
  spread: number;
  /** refTicks is a live real-stock price: quote right around it instead of drifting. */
  follow?: boolean;
};

const WRONG_SESSION_STATE = 6004;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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

export async function keypairClient(kp: Keypair) {
  const er = await teeConnection(kp.publicKey, async (m) => nacl.sign.detached(m, kp.secretKey));
  return new AuctionClient(walletOf(kp), baseConnection(), er);
}

async function waitDelegated(pda: PublicKey, timeoutS = 30) {
  const tee = publicTeeConnection();
  const base = baseConnection();
  for (let i = 0; i < timeoutS; i++) {
    const [b, e] = await Promise.all([base.getAccountInfo(pda).catch(() => null), tee.getAccountInfo(pda).catch(() => null)]);
    if (b?.owner.equals(DELEGATION_PROGRAM_ID) && e?.owner.equals(PROGRAM_ID)) return;
    await sleep(1_000);
  }
  throw new Error(`not delegated after ${timeoutS}s`);
}

const errorCode = (e: unknown) => {
  const m = /custom program error: 0x([0-9a-f]+)/i.exec(String((e as Error)?.message) + JSON.stringify((e as { logs?: string[] })?.logs ?? []));
  return m ? parseInt(m[1], 16) : null;
};

/** One pass. Returns log lines. Safe to call repeatedly; never needs local state. */
export async function keeperTick(c: AuctionClient, keeper: Keypair, cfg: KeeperConfig, activity?: AuctionClient | null): Promise<string[]> {
  const out: string[] = [];
  const { market } = cfg;

  // ── Keeper: book back on Solana ────────────────────────
  const bookBase = await c.fetchBookBase(market); // null while delegated
  if (bookBase) {
    if (bookBase.status === 2) {
      await c.reopenBook(market);
      out.push("reopened book");
      return out;
    }
    if (bookBase.status === 0) {
      const topped = await topUpBook(c, keeper, market);
      if (topped) out.push(`book rent topped up by ${topped} lamports`);
      await c.delegateBookAndTape(market, await teeValidatorIdentity());
      await waitDelegated(bookPda(market));
      out.push("book + tape delegated to the Private ER");
    } else {
      return out;
    }
  }

  // ── Keeper: delegated. Start a session if none is running. ──
  try {
    await c.startSession(market, cfg.intervalSlots, cfg.sessionBatches);
    out.push(`session started: ${cfg.sessionBatches} batches of ${cfg.intervalSlots} slots`);
    return out; // the tape still shows last session's count until the first batch clears
  } catch (e) {
    if (errorCode(e) !== WRONG_SESSION_STATE) {
      out.push(`book not ready (${String((e as Error).message).split("\n")[0].slice(0, 80)})`);
      return out; // e.g. still committing back to Solana
    }
  }

  const tape = await fetchTape(publicTeeConnection(), market);
  if (!tape) return out;
  if (tape.batchNo.toNumber() >= cfg.sessionBatches) {
    out.push(...(await closeSession(c, market)));
    return out;
  }

  // ── Maker ────────────────────────────────────────────────
  await c.syncReceipts(market);
  const orders = await c.myOrders(market);
  for (const o of orders.filter((o) => !o.open)) {
    await c.claim(market, o.slot);
    if (o.filledLots > 0) out.push(`maker ${o.side} filled ${o.filledLots}/${o.qtyLots} @ limit ${o.priceTicks}`);
  }
  // Requote every tick so the price can wander: cancelled quotes are claimed next tick.
  for (const o of orders.filter((o) => o.open)) await c.cancelOrder(market, o.slot).catch(() => null);

  // Reference: a gentle random walk from the last print, loosely tied to the anchor.
  const last = tape.lastPriceTicks.toNumber();
  const center = cfg.follow ? cfg.refTicks : last > 0 ? 0.95 * last + 0.05 * cfg.refTicks : cfg.refTicks;
  const ref = center * (1 + (Math.random() - 0.5) * (cfg.follow ? 0.003 : 0.008));
  const size = () => 1 + Math.floor(Math.random() * 5);
  const bid = Math.floor(ref * (1 - cfg.spread));
  const ask = Math.ceil(ref * (1 + cfg.spread));
  await c.placeOrder(market, "bid", bid, size(), cfg.ttlBatches);
  await c.placeOrder(market, "ask", ask, size(), cfg.ttlBatches);
  out.push(`maker quotes ${bid} / ${ask}`);

  // ── Activity bot: one small order that crosses the maker, so the market trades ──
  if (activity) {
    await activity.syncReceipts(market).catch(() => null);
    const mine = await activity.myOrders(market);
    for (const o of mine.filter((o) => !o.open)) await activity.claim(market, o.slot).catch(() => null);
    if (!mine.some((o) => o.open)) {
      const buy = Math.random() < 0.5;
      const lots = 1 + Math.floor(Math.random() * 3);
      await activity.placeOrder(market, buy ? "bid" : "ask", buy ? ask + Math.ceil(ref * 0.002) : Math.max(1, bid - Math.ceil(ref * 0.002)), lots, 10);
      out.push(`activity bot ${buy ? "buys" : "sells"} ${lots}`);
    }
  }
  return out;
}

/**
 * The Book pays its own ephemeral rent on the ER (book permission + Hydra crank),
 * and that spend is committed back to Solana. Before each delegation, refill it
 * to what it held right after init_market.
 */
async function topUpBook(c: AuctionClient, keeper: Keypair, market: PublicKey) {
  const book = bookPda(market);
  const sigs = await c.baseConnection.getSignaturesForAddress(book, { limit: 1000 });
  const first = sigs[sigs.length - 1];
  const tx = first && (await c.baseConnection.getTransaction(first.signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 }));
  const keys = tx?.transaction.message.getAccountKeys().staticAccountKeys ?? [];
  const i = keys.findIndex((k) => k.equals(book));
  if (!tx?.meta || i < 0) throw new Error("cannot find the book's init transaction");
  const funded = tx.meta.postBalances[i];
  const now = (await c.baseConnection.getAccountInfo(book))?.lamports ?? 0;
  if (now >= funded) return 0;
  await sendAndConfirmTransaction(
    c.baseConnection,
    new Transaction().add(SystemProgram.transfer({ fromPubkey: keeper.publicKey, toPubkey: book, lamports: funded - now })),
    [keeper],
    { commitment: "confirmed" },
  );
  return funded - now;
}

/** Force-claim every known trader, then commit + undelegate the scrubbed book and tape. */
async function closeSession(c: AuctionClient, market: PublicKey) {
  const m = await c.fetchMarket(market);
  const traders = await findTraders(c, market, m.baseMint, m.quoteMint);
  traders.add(traderPda(market, c.me).toBase58());
  await Promise.all(
    [...traders].map((t) => c.forceClaimAll(market, new PublicKey(t)).catch(() => null)), // not delegated / nothing to claim
  );
  const { baseSig } = await c.endSession(market);
  return [`session over: ${traders.size} trader(s) settled, book + tape committed to Solana ${baseSig}`];
}

/** Traders of this market, from public deposit transactions into the vaults. */
async function findTraders(c: AuctionClient, market: PublicKey, baseMint: PublicKey, quoteMint: PublicKey) {
  const found = new Set<string>();
  const vaults = [getAssociatedTokenAddressSync(baseMint, market, true), getAssociatedTokenAddressSync(quoteMint, market, true)];
  const sigs = new Set<string>();
  for (const v of vaults) for (const s of await c.baseConnection.getSignaturesForAddress(v, { limit: 500 })) sigs.add(s.signature);
  const coder = c.base.coder.instruction as BorshInstructionCoder;
  const list = [...sigs];
  for (let i = 0; i < list.length; i += 20) {
    const txs = await Promise.all(
      list.slice(i, i + 20).map((s) =>
        c.baseConnection.getTransaction(s, { commitment: "confirmed", maxSupportedTransactionVersion: 0 }).catch(() => null),
      ),
    );
    for (const tx of txs) {
      if (!tx) continue;
      const keys = tx.transaction.message.getAccountKeys().staticAccountKeys;
      for (const ix of tx.transaction.message.compiledInstructions) {
        if (!keys[ix.programIdIndex].equals(PROGRAM_ID)) continue;
        try {
          if (coder.decode(Buffer.from(ix.data))?.name === "deposit") found.add(keys[ix.accountKeyIndexes[2]].toBase58());
        } catch {
          // not an instruction we decode
        }
      }
    }
  }
  return found;
}
