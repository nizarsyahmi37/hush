/**
 * Typed actions for the batch-auction program. Every function names the layer
 * it targets: BASE (Solana) or ER (Private Ephemeral Rollup, TEE).
 */
import { AnchorProvider, BN, Program } from "@coral-xyz/anchor";
import { DELEGATION_PROGRAM_ID, GetCommitmentSignature } from "@magicblock-labs/ephemeral-rollups-sdk";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  VersionedTransaction,
  type TransactionInstruction,
} from "@solana/web3.js";
import { PROGRAM_ID } from "./config";
import idl from "./idl/batch_auction.json";
import type { BatchAuction } from "./idl/batch_auction";
import { bookPda, crankPda, marketPda, tapePda, traderPda } from "./pdas";

export type Side = "bid" | "ask";

/** Browser wallet adapter or a Node keypair wrapper: no `payer` needed. */
export type SignerWallet = {
  publicKey: PublicKey;
  signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T>;
  signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]>;
};
type ProviderWallet = ConstructorParameters<typeof AnchorProvider>[1];

/** A MagicBlock Session Keys session: a local hot key plus its on-chain SessionTokenV2. */
export type TradingSession = { keypair: Keypair; token: PublicKey; validUntil: number };

export type OrderView = {
  slot: number;
  side: Side;
  open: boolean;
  priceTicks: number;
  qtyLots: number;
  filledLots: number;
  settledQuote: bigint;
  /** Unique per order in this book. */
  seq: string;
};

export class AuctionClient {
  readonly base: Program<BatchAuction>;
  readonly er: Program<BatchAuction>;
  /** When set, order entry / cancel / claim / sync are signed by the session key: no wallet popups. */
  session: TradingSession | null = null;

  constructor(
    readonly wallet: SignerWallet,
    readonly baseConnection: Connection,
    readonly erConnection: Connection,
  ) {
    this.base = new Program(idl as BatchAuction, new AnchorProvider(baseConnection, wallet as ProviderWallet, { commitment: "confirmed" }));
    this.er = new Program(idl as BatchAuction, new AnchorProvider(erConnection, wallet as ProviderWallet, { commitment: "confirmed" }));
  }

  get me() {
    return this.wallet.publicKey;
  }

  /** Send to the ER with the wallet: blockhash and fee payer from the ER, preflight kept on. */
  async sendEr(...ixs: TransactionInstruction[]): Promise<string> {
    const tx = new Transaction().add(...ixs);
    tx.feePayer = this.me;
    tx.recentBlockhash = (await this.erConnection.getLatestBlockhash()).blockhash;
    const signed = await this.wallet.signTransaction(tx);
    const sig = await this.erConnection.sendRawTransaction(signed.serialize());
    await this.erConnection.confirmTransaction(sig, "confirmed");
    return sig;
  }

  /** Send a trading instruction: signed by the session key if one is active, else the wallet. */
  private async sendTrade(ix: TransactionInstruction): Promise<string> {
    if (!this.session) return this.sendEr(ix);
    const tx = new Transaction().add(ix);
    tx.feePayer = this.session.keypair.publicKey;
    tx.recentBlockhash = (await this.erConnection.getLatestBlockhash()).blockhash;
    tx.sign(this.session.keypair);
    const sig = await this.erConnection.sendRawTransaction(tx.serialize());
    await this.erConnection.confirmTransaction(sig, "confirmed");
    return sig;
  }

  /** Accounts shared by session-aware trading instructions. */
  private tradeAccounts(market: PublicKey) {
    return {
      signer: this.session ? this.session.keypair.publicKey : this.me,
      trader: traderPda(market, this.me),
      book: bookPda(market),
      // Anchor optional account: the program ID stands for "None".
      sessionToken: this.session ? this.session.token : PROGRAM_ID,
    };
  }

  /** After an ER commit/undelegate, find and confirm the base-layer settlement tx. */
  async confirmCommit(erSig: string): Promise<string> {
    const baseSig = await GetCommitmentSignature(erSig, this.erConnection);
    await this.baseConnection.confirmTransaction(baseSig, "confirmed");
    return baseSig;
  }

  // ───────────────────────── operator: BASE ─────────────────────────

  async initMarket(baseMint: PublicKey, quoteMint: PublicKey, lotSize: number, tickSize: number) {
    const sig = await this.base.methods
      .initMarket({ lotSize: new BN(lotSize), tickSize: new BN(tickSize) })
      .accounts({ authority: this.me, baseMint, quoteMint })
      .rpc();
    return { sig, market: marketPda(baseMint, quoteMint, this.me) };
  }

  /** BASE: delegate Book and Tape to the TEE validator (same ER, so one tx can touch both). */
  async delegateBookAndTape(market: PublicKey, validator: PublicKey) {
    const a = await this.base.methods
      .delegateBook()
      .accountsPartial({ authority: this.me, market, validator })
      .instruction();
    const b = await this.base.methods
      .delegateTape()
      .accountsPartial({ authority: this.me, market, validator })
      .instruction();
    return this.base.provider.sendAndConfirm!(new Transaction().add(a, b));
  }

  /** BASE: after `end_session` undelegated the book. */
  async reopenBook(market: PublicKey) {
    return this.base.methods.reopenBook().accountsPartial({ authority: this.me, book: bookPda(market) }).rpc();
  }

  // ───────────────────────── operator: ER ─────────────────────────

  /** ER: seal the book and start the Hydra crank. ~100 ER slots ≈ 1 s on devnet-tee. */
  async startSession(market: PublicKey, intervalSlots: number, sessionBatches: number) {
    const book = bookPda(market);
    const seed = crypto.getRandomValues(new Uint8Array(32));
    const ix = await this.er.methods
      .startSession({ seed: Array.from(seed), intervalSlots: new BN(intervalSlots), sessionBatches: new BN(sessionBatches) })
      .accountsPartial({ authority: this.me, book, tape: tapePda(market), crank: crankPda(book, seed) })
      .instruction();
    return this.sendEr(ix);
  }

  /** ER: commit the public tape to Solana (max 8 per delegation). */
  async checkpointTape(market: PublicKey) {
    const ix = await this.er.methods.checkpointTape().accountsPartial({ payer: this.me, tape: tapePda(market) }).instruction();
    const sig = await this.sendEr(ix);
    return { erSig: sig, baseSig: await this.confirmCommit(sig) };
  }

  /** ER: close the sealed book (all slots claimed) and commit+undelegate Book and Tape. */
  async endSession(market: PublicKey) {
    const ix = await this.er.methods
      .endSession()
      .accountsPartial({ authority: this.me, book: bookPda(market), tape: tapePda(market) })
      .instruction();
    const sig = await this.sendEr(ix);
    return { erSig: sig, baseSig: await this.confirmCommit(sig) };
  }

  // ───────────────────────── trader: BASE ─────────────────────────

  async openTrader(market: PublicKey) {
    return this.base.methods.openTrader().accounts({ owner: this.me, market }).rpc();
  }

  async deposit(market: PublicKey, baseMint: PublicKey, quoteMint: PublicKey, baseAmount: bigint, quoteAmount: bigint) {
    return this.base.methods
      .deposit(new BN(baseAmount.toString()), new BN(quoteAmount.toString()))
      .accountsPartial({
        owner: this.me,
        market,
        trader: traderPda(market, this.me),
        ownerBase: getAssociatedTokenAddressSync(baseMint, this.me),
        ownerQuote: getAssociatedTokenAddressSync(quoteMint, this.me),
        baseVault: getAssociatedTokenAddressSync(baseMint, market, true),
        quoteVault: getAssociatedTokenAddressSync(quoteMint, market, true),
      })
      .rpc();
  }

  async delegateTrader(market: PublicKey, validator: PublicKey) {
    return this.base.methods.delegateTrader().accounts({ owner: this.me, market, validator }).rpc();
  }

  async withdraw(market: PublicKey, baseMint: PublicKey, quoteMint: PublicKey, baseAmount: bigint, quoteAmount: bigint) {
    return this.base.methods
      .withdraw(new BN(baseAmount.toString()), new BN(quoteAmount.toString()))
      .accountsPartial({
        owner: this.me,
        market,
        trader: traderPda(market, this.me),
        ownerBase: getAssociatedTokenAddressSync(baseMint, this.me),
        ownerQuote: getAssociatedTokenAddressSync(quoteMint, this.me),
        baseVault: getAssociatedTokenAddressSync(baseMint, market, true),
        quoteVault: getAssociatedTokenAddressSync(quoteMint, market, true),
      })
      .rpc();
  }

  // ───────────────────────── trader: ER ─────────────────────────

  /** ER: make the Trader owner-only. Must run before the first order. */
  async initTraderPermission(market: PublicKey) {
    const ix = await this.er.methods
      .initTraderPermission()
      .accountsPartial({ owner: this.me, trader: traderPda(market, this.me) })
      .instruction();
    return this.sendEr(ix);
  }

  /**
   * ER: sealed limit order. The TEE does not show transaction logs to
   * non-members, so the slot is read back from the owner-only Trader receipts.
   */
  async placeOrder(market: PublicKey, side: Side, priceTicks: number, qtyLots: number, ttlBatches: number) {
    const ix = await this.er.methods
      .placeOrder(side === "bid" ? 0 : 1, new BN(priceTicks), new BN(qtyLots), new BN(ttlBatches))
      .accountsPartial(this.tradeAccounts(market))
      .instruction();
    const sig = await this.sendTrade(ix);
    const orders = await this.myOrders(market);
    const newest = orders.reduce<{ o: OrderView; seq: bigint } | null>((best, o, i) => {
      const seq = this.lastReceiptSeqs[i];
      return !best || seq > best.seq ? { o, seq } : best;
    }, null);
    return { sig, slot: newest ? newest.o.slot : null };
  }

  async cancelOrder(market: PublicKey, slot: number) {
    const ix = await this.er.methods.cancelOrder(slot).accountsPartial(this.tradeAccounts(market)).instruction();
    return this.sendTrade(ix);
  }

  async claim(market: PublicKey, slot: number) {
    const ix = await this.er.methods.claim(slot).accountsPartial(this.tradeAccounts(market)).instruction();
    return this.sendTrade(ix);
  }

  /** ER: copy my fills from the sealed book into my owner-only receipts. */
  async syncReceipts(market: PublicKey) {
    const ix = await this.er.methods.syncReceipts().accountsPartial(this.tradeAccounts(market)).instruction();
    return this.sendTrade(ix);
  }

  private lastReceiptSeqs: bigint[] = [];

  /** ER (owner token): my orders as last synced. */
  async myOrders(market: PublicKey): Promise<OrderView[]> {
    const t = await this.er.account.trader.fetch(traderPda(market, this.me));
    const used = t.receipts.filter((r) => r.used);
    this.lastReceiptSeqs = used.map((r) => BigInt(r.seq.toString()));
    return used.map((r) => ({
      slot: r.slot,
      side: r.side === 0 ? "bid" : "ask",
      open: r.status === 1,
      priceTicks: r.priceTicks.toNumber(),
      qtyLots: r.qtyLots.toNumber(),
      filledLots: r.filledLots.toNumber(),
      settledQuote: BigInt(r.settledQuote.toString()),
      seq: r.seq.toString(),
    }));
  }

  /** ER: drop the permission and commit+undelegate the Trader so `withdraw` works on Solana. */
  async closeTraderSession(market: PublicKey) {
    const ix = await this.er.methods
      .closeTraderSession()
      .accountsPartial({ owner: this.me, trader: traderPda(market, this.me) })
      .instruction();
    const sig = await this.sendEr(ix);
    return { erSig: sig, baseSig: await this.confirmCommit(sig) };
  }

  /**
   * BASE, one wallet popup: open the trader account (if new), deposit, delegate
   * to the Private ER, and create a MagicBlock session key, all in one transaction.
   */
  async join(
    market: PublicKey,
    baseMint: PublicKey,
    quoteMint: PublicKey,
    baseAmount: bigint,
    quoteAmount: bigint,
    validator: PublicKey,
    sessionSeconds = 60 * 60,
  ) {
    const { buildCreateSessionIx } = await import("./session");
    const tx = new Transaction();
    const traderInfo = await this.baseConnection.getAccountInfo(traderPda(market, this.me));
    if (!traderInfo) tx.add(await this.base.methods.openTrader().accounts({ owner: this.me, market }).instruction());
    if (baseAmount > 0n || quoteAmount > 0n) {
      tx.add(
        await this.base.methods
          .deposit(new BN(baseAmount.toString()), new BN(quoteAmount.toString()))
          .accountsPartial({
            owner: this.me,
            market,
            trader: traderPda(market, this.me),
            ownerBase: getAssociatedTokenAddressSync(baseMint, this.me),
            ownerQuote: getAssociatedTokenAddressSync(quoteMint, this.me),
            baseVault: getAssociatedTokenAddressSync(baseMint, market, true),
            quoteVault: getAssociatedTokenAddressSync(quoteMint, market, true),
          })
          .instruction(),
      );
    }
    tx.add(await this.base.methods.delegateTrader().accounts({ owner: this.me, market, validator }).instruction());
    const session = await buildCreateSessionIx(this.wallet, this.baseConnection, sessionSeconds);
    tx.add(session.ix);
    const { blockhash, lastValidBlockHeight } = await this.baseConnection.getLatestBlockhash();
    tx.recentBlockhash = blockhash;
    tx.feePayer = this.me;
    tx.partialSign(session.session.keypair);
    const signed = await this.wallet.signTransaction(tx);
    const sig = await this.baseConnection.sendRawTransaction(signed.serialize());
    const res = await this.baseConnection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
    if (res.value.err) throw new Error(`join failed: ${JSON.stringify(res.value.err)}`);
    this.session = session.session;
    return sig;
  }

  /** ER, market authority only, after the last batch: settle a trader's unclaimed orders. */
  async forceClaimAll(market: PublicKey, trader: PublicKey) {
    const ix = await this.er.methods
      .forceClaimAll()
      .accountsPartial({ authority: this.me, book: bookPda(market), trader })
      .instruction();
    return this.sendEr(ix);
  }

  /** BASE: book status while undelegated (null while it is delegated to the ER). */
  async fetchBookBase(market: PublicKey) {
    const info = await this.baseConnection.getAccountInfo(bookPda(market));
    if (!info || !info.owner.equals(PROGRAM_ID)) return null;
    return this.base.coder.accounts.decode("book", info.data) as { status: number; usedSlots: number };
  }

  /** BASE + ER: where this wallet's Trader account lives right now. */
  async traderLocation(market: PublicKey): Promise<"none" | "solana" | "rollup"> {
    const info = await this.baseConnection.getAccountInfo(traderPda(market, this.me));
    if (!info) return "none";
    return info.owner.equals(DELEGATION_PROGRAM_ID) ? "rollup" : "solana";
  }

  /** ER: wait until the delegated Trader is live on the rollup. */
  async waitTraderOnEr(market: PublicKey, timeoutS = 30) {
    for (let i = 0; i < timeoutS; i++) {
      const info = await this.erConnection.getAccountInfo(traderPda(market, this.me)).catch(() => null);
      if (info?.owner.equals(PROGRAM_ID)) return;
      await new Promise((r) => setTimeout(r, 1_000));
    }
    throw new Error("trader not visible on the rollup yet, retry in a moment");
  }

  // ───────────────────────── reads ─────────────────────────

  /** ER (needs this owner's token): the trader's private balances. */
  fetchTraderEr(market: PublicKey) {
    return this.er.account.trader.fetchNullable(traderPda(market, this.me));
  }

  fetchMarket(market: PublicKey) {
    return this.base.account.market.fetch(market);
  }


}

/** Public tape read (no permission on the Tape, so no token needed). */
export async function fetchTape(erConnection: Connection, market: PublicKey) {
  const program = new Program<BatchAuction>(idl as BatchAuction, { connection: erConnection });
  return program.account.tape.fetchNullable(tapePda(market));
}
