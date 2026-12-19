/**
 * Add one more practice market, run by the existing demo keeper.
 *
 *   SYMBOL=LEAF REF_TICKS=4200 npm run demo:add-market
 *
 * Reuses the demo's test USDC (so one starter pack's dollars work everywhere),
 * creates a new test-stock mint, the market and the maker's private trader
 * account, then appends the market to app/.demo/markets.json.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createMint,
  getAssociatedTokenAddressSync,
  mintTo,
} from "@solana/spl-token";
import { PublicKey, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { baseConnection, teeValidatorIdentity } from "../src/lib/connections";
import { traderPda } from "../src/lib/pdas";
import { DEMO_DIR, KEEPER_KEY, clientFor, loadDemo, loadKeypair, waitDelegated } from "./common";

const LIST = resolve(DEMO_DIR, "markets.json");

async function main() {
  const symbol = process.env.SYMBOL;
  const refTicks = Number(process.env.REF_TICKS);
  if (!symbol || !refTicks) throw new Error("set SYMBOL and REF_TICKS");
  const list: { symbol: string; market: string; baseMint: string; quoteMint: string; refTicks: number }[] = existsSync(LIST)
    ? JSON.parse(readFileSync(LIST, "utf8"))
    : [];
  if (list.some((m) => m.symbol === symbol)) throw new Error(`${symbol} already exists`);

  const base = baseConnection();
  const keeper = loadKeypair(KEEPER_KEY);
  const usdc = new PublicKey(loadDemo().quoteMint);
  const stock = await createMint(base, keeper, keeper.publicKey, null, 6);
  console.log(symbol, "stock mint", stock.toBase58());

  const k = await clientFor(keeper);
  const { market } = await k.initMarket(stock, usdc, 1_000_000, 10_000);
  console.log(symbol, "market", market.toBase58());

  // Maker inventory, sized so it can quote both sides for a long time.
  const shares = 50_000n * 1_000_000n;
  const dollars = BigInt(Math.round((refTicks / 100) * 50_000)) * 1_000_000n;
  await sendAndConfirmTransaction(
    base,
    new Transaction().add(
      createAssociatedTokenAccountIdempotentInstruction(keeper.publicKey, getAssociatedTokenAddressSync(stock, keeper.publicKey), keeper.publicKey, stock),
    ),
    [keeper],
  );
  await mintTo(base, keeper, stock, getAssociatedTokenAddressSync(stock, keeper.publicKey), keeper, shares);
  await mintTo(base, keeper, usdc, getAssociatedTokenAddressSync(usdc, keeper.publicKey), keeper, dollars);

  await k.join(market, stock, usdc, shares, dollars, await teeValidatorIdentity(), 60);
  await waitDelegated(traderPda(market, keeper.publicKey));
  await k.initTraderPermission(market);

  list.push({ symbol, market: market.toBase58(), baseMint: stock.toBase58(), quoteMint: usdc.toBase58(), refTicks });
  writeFileSync(LIST, JSON.stringify(list, null, 2));
  console.log(`${symbol} ready`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
