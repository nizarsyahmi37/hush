/**
 * End-to-end walk-through on Solana devnet + MagicBlock devnet-tee.
 *
 *   npm run e2e:devnet
 *
 * Needs the program deployed to devnet (see README) and an operator keypair
 * with ~1 devnet SOL at OPERATOR_KEYPAIR (default ~/.config/solana/id.json).
 * Creates two throwaway traders, two test mints (a stand-in tokenized stock and
 * a stand-in USDC), one market, one short session, one crossing batch.
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import nacl from "tweetnacl";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createMint,
  getAssociatedTokenAddressSync,
  mintTo,
} from "@solana/spl-token";
import {
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  VersionedTransaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import { AuctionClient, type SignerWallet } from "../src/lib/client";
import { DELEGATION_PROGRAM_ID } from "@magicblock-labs/ephemeral-rollups-sdk";
import { PROGRAM_ID } from "../src/lib/config";
import { baseConnection, publicTeeConnection, teeConnection, teeValidatorIdentity } from "../src/lib/connections";
import { bookPda, traderPda } from "../src/lib/pdas";
import { createTradingSession } from "../src/lib/session";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function load(path: string) {
  const p = path.replace(/^~/, homedir());
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(p, "utf8"))));
}

function walletOf(kp: Keypair): SignerWallet {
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

async function clientFor(kp: Keypair) {
  const er = await teeConnection(kp.publicKey, async (m) => nacl.sign.detached(m, kp.secretKey));
  return new AuctionClient(walletOf(kp), baseConnection(), er);
}

async function main() {
  const base = baseConnection();
  const operator = load(process.env.OPERATOR_KEYPAIR ?? "~/.config/solana/id.json");
  const alice = Keypair.generate(); // buyer
  const bob = Keypair.generate(); // seller
  console.log("operator", operator.publicKey.toBase58());

  // Fund traders for rent + delegation deposits.
  await sendAndConfirmTransaction(
    base,
    new Transaction().add(
      SystemProgram.transfer({ fromPubkey: operator.publicKey, toPubkey: alice.publicKey, lamports: 0.1 * LAMPORTS_PER_SOL }),
      SystemProgram.transfer({ fromPubkey: operator.publicKey, toPubkey: bob.publicKey, lamports: 0.1 * LAMPORTS_PER_SOL }),
    ),
    [operator],
  );

  // Stand-in mints: a 6-decimal "tokenized stock" and a 6-decimal "USDC".
  const stock = await createMint(base, operator, operator.publicKey, null, 6);
  const usdc = await createMint(base, operator, operator.publicKey, null, 6);
  // Create all four ATAs in one idempotent tx, then mint by derived address
  // (avoids read-after-write lag on load-balanced devnet RPCs).
  const ata = (mint: PublicKey, owner: PublicKey) => getAssociatedTokenAddressSync(mint, owner);
  const ataTx = new Transaction();
  for (const kp of [alice, bob])
    for (const mint of [stock, usdc])
      ataTx.add(createAssociatedTokenAccountIdempotentInstruction(operator.publicKey, ata(mint, kp.publicKey), kp.publicKey, mint));
  await sendAndConfirmTransaction(base, ataTx, [operator]);
  await mintTo(base, operator, usdc, ata(usdc, alice.publicKey), operator, 1_000_000_000n);
  await mintTo(base, operator, stock, ata(stock, bob.publicKey), operator, 10_000_000n);

  const op = await clientFor(operator);
  const validator = await teeValidatorIdentity();
  console.log("TEE validator", validator.toBase58());

  // 1 lot = 1 share (1e6 atoms); 1 tick = 0.01 USDC per share (1e4 atoms).
  const { market } = await op.initMarket(stock, usdc, 1_000_000, 10_000);
  console.log("market", market.toBase58());
  await op.delegateBookAndTape(market, validator);
  await waitDelegated(bookPda(market));
  // 100 ER slots ≈ 1 s on devnet-tee; 40 batches ≈ 40 s session.
  await op.startSession(market, 100, 40);
  console.log("session live");

  const a = await clientFor(alice);
  const b = await clientFor(bob);
  for (const [c, baseAmt, quoteAmt] of [
    [a, 0n, 500_000_000n],
    [b, 5_000_000n, 0n],
  ] as const) {
    await c.openTrader(market);
    await c.deposit(market, stock, usdc, baseAmt, quoteAmt);
    await c.delegateTrader(market, validator);
    await waitDelegated(traderPda(market, c.me));
    await c.initTraderPermission(market);
  }

  // Alice trades through a MagicBlock session key (one wallet signature, then no popups).
  a.session = await createTradingSession(a.wallet, base);
  console.log("alice session key", a.session.keypair.publicKey.toBase58());

  // Alice bids 3 shares at <= $101.00, Bob offers 2 at >= $99.50 -> one batch clears 2 lots.
  const bid = await a.placeOrder(market, "bid", 10_100, 3, 3);
  const ask = await b.placeOrder(market, "ask", 9_950, 2, 3);
  console.log("orders in slots", bid.slot, ask.slot);
  if (bid.slot === null || ask.slot === null) throw new Error("order slot not found in receipts");

  console.log("waiting for the bid to expire (3 batches)...");
  await sleep(5_000);
  await a.syncReceipts(market);
  await b.syncReceipts(market);
  console.log("alice receipts (owner-only):", await a.myOrders(market));
  console.log("bob   receipts (owner-only):", await b.myOrders(market));
  await a.claim(market, bid.slot);
  await b.claim(market, ask.slot);
  console.log("alice (private, ER):", fmt(await a.fetchTraderEr(market)));
  console.log("bob   (private, ER):", fmt(await b.fetchTraderEr(market)));

  // A stranger with a valid TEE token tries to read the sealed book and Alice's account.
  const eve = await clientFor(Keypair.generate());
  const [bookSeen, aliceSeen] = await Promise.all([
    eve.erConnection.getAccountInfo(bookPda(market)),
    eve.erConnection.getAccountInfo(traderPda(market, alice.publicKey)),
  ]);
  console.log("break test: stranger reads book =", bookSeen ? "VISIBLE (FAIL)" : "hidden", "| alice's account =", aliceSeen ? "VISIBLE (FAIL)" : "hidden");

  for (const c of [a, b]) {
    const { baseSig } = await c.closeTraderSession(market);
    console.log("trader settled on Solana", baseSig);
  }

  console.log("waiting for the session's last batch…");
  await sleep(40_000);
  const { baseSig } = await op.endSession(market);
  console.log("book + tape settled on Solana", baseSig);

  const t = await a.base.account.trader.fetch(traderPda(market, alice.publicKey));
  await a.withdraw(market, stock, usdc, BigInt(t.freeBase.toString()), BigInt(t.freeQuote.toString()));
  console.log("alice withdrew", t.freeBase.toString(), "stock atoms and", t.freeQuote.toString(), "USDC atoms");
}

function fmt(t: { freeBase: { toString(): string }; freeQuote: { toString(): string } } | null) {
  return t ? `base ${t.freeBase.toString()} · quote ${t.freeQuote.toString()}` : "not found";
}

/**
 * Wait until the account is owned by the Delegation Program on Solana and by
 * our program on the TEE. (The devnet router answers "delegated to unknown ER
 * node" for devnet-tee accounts, so it can't be used for TEE placement.)
 */
async function waitDelegated(pda: import("@solana/web3.js").PublicKey) {
  const tee = publicTeeConnection();
  for (let i = 0; i < 30; i++) {
    const [b, e] = await Promise.all([
      baseConnection().getAccountInfo(pda).catch(() => null),
      tee.getAccountInfo(pda).catch(() => null),
    ]);
    if (b?.owner.equals(DELEGATION_PROGRAM_ID) && e?.owner.equals(PROGRAM_ID)) return;
    await sleep(1_000);
  }
  throw new Error(`not delegated after 30s: ${pda.toBase58()}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
