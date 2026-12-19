/**
 * One-time setup of the public demo market on devnet.
 *
 *   npm run demo:setup
 *
 * - Generates a dedicated keeper keypair in app/.demo/keeper.json (devnet only;
 *   it is the market authority, the test-mint authority, the faucet and the maker).
 * - Funds it from your CLI wallet (OPERATOR_KEYPAIR, default ~/.config/solana/id.json).
 * - Creates two clearly-named test mints, the market, and the maker's trader account
 *   with a large deposit, delegated to the Private ER and made private.
 */
import { mkdirSync } from "node:fs";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createMint,
  getAssociatedTokenAddressSync,
  mintTo,
} from "@solana/spl-token";
import { Keypair, LAMPORTS_PER_SOL, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { baseConnection, teeValidatorIdentity } from "../src/lib/connections";
import { traderPda } from "../src/lib/pdas";
import {
  DEMO_DIR,
  KEEPER_KEY,
  clientFor,
  demoExists,
  loadKeypair,
  saveDemo,
  saveKeypair,
  waitDelegated,
} from "./common";

const FUND_SOL = Number(process.env.KEEPER_FUND_SOL ?? 2);

async function main() {
  if (demoExists()) throw new Error("app/.demo already has a demo market; delete it to start over");
  mkdirSync(DEMO_DIR, { recursive: true });
  const base = baseConnection();
  const operator = loadKeypair(process.env.OPERATOR_KEYPAIR ?? "~/.config/solana/id.json");
  const keeper = Keypair.generate();
  saveKeypair(KEEPER_KEY, keeper);
  console.log("keeper", keeper.publicKey.toBase58());

  await sendAndConfirmTransaction(
    base,
    new Transaction().add(
      SystemProgram.transfer({ fromPubkey: operator.publicKey, toPubkey: keeper.publicKey, lamports: FUND_SOL * LAMPORTS_PER_SOL }),
    ),
    [operator],
  );

  // Test mints, 6 decimals. 1 lot = 1 share; 1 tick = $0.01 per share.
  const stock = await createMint(base, keeper, keeper.publicKey, null, 6);
  const usdc = await createMint(base, keeper, keeper.publicKey, null, 6);
  console.log("demo stock mint", stock.toBase58(), "| demo USDC mint", usdc.toBase58());

  const k = await clientFor(keeper);
  const { market } = await k.initMarket(stock, usdc, 1_000_000, 10_000);
  console.log("market", market.toBase58());

  // Maker inventory: 50,000 demo shares and 20,000,000 demo USDC.
  const ataTx = new Transaction();
  for (const mint of [stock, usdc])
    ataTx.add(createAssociatedTokenAccountIdempotentInstruction(keeper.publicKey, getAssociatedTokenAddressSync(mint, keeper.publicKey), keeper.publicKey, mint));
  await sendAndConfirmTransaction(base, ataTx, [keeper]);
  const shares = 50_000n * 1_000_000n;
  const dollars = 20_000_000n * 1_000_000n;
  await mintTo(base, keeper, stock, getAssociatedTokenAddressSync(stock, keeper.publicKey), keeper, shares);
  await mintTo(base, keeper, usdc, getAssociatedTokenAddressSync(usdc, keeper.publicKey), keeper, dollars);

  const validator = await teeValidatorIdentity();
  await k.join(market, stock, usdc, shares, dollars, validator, 60);
  await waitDelegated(traderPda(market, keeper.publicKey));
  await k.initTraderPermission(market);

  saveDemo({
    market: market.toBase58(),
    baseMint: stock.toBase58(),
    quoteMint: usdc.toBase58(),
    refTicks: Number(process.env.REF_TICKS ?? 25_000), // $250.00
    intervalSlots: 100, // ~1 s on devnet-tee
    sessionBatches: Number(process.env.SESSION_BATCHES ?? 3_600), // ~1 h per session
  });
  console.log("demo ready: npm run demo:bot");
  console.log(`NEXT_PUBLIC_DEMO_MARKET=${market.toBase58()}`);
  console.log(`NEXT_PUBLIC_DEMO_BASE_MINT=${stock.toBase58()}`);
  console.log(`NEXT_PUBLIC_DEMO_QUOTE_MINT=${usdc.toBase58()}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
