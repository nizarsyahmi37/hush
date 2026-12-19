/**
 * Create the activity bot: a second, clearly labelled bot trader that places one
 * small order crossing the maker on each keeper tick, so practice markets trade
 * even when no visitor is around. Joins every market in .demo/demo.json and
 * .demo/markets.json, funded by the keeper (devnet test tokens only).
 *
 *   npm run demo:activity
 * then set ACTIVITY_SECRET_KEY (contents of .demo/activity.json) on Vercel.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
  mintTo,
} from "@solana/spl-token";
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { baseConnection, teeValidatorIdentity } from "../src/lib/connections";
import { traderPda } from "../src/lib/pdas";
import { DEMO_DIR, KEEPER_KEY, clientFor, loadDemo, loadKeypair, saveKeypair, waitDelegated } from "./common";

const KEY = resolve(DEMO_DIR, "activity.json");

async function main() {
  const base = baseConnection();
  const keeper = loadKeypair(KEEPER_KEY);
  const bot = existsSync(KEY) ? loadKeypair(KEY) : Keypair.generate();
  if (!existsSync(KEY)) saveKeypair(KEY, bot);
  console.log("activity bot", bot.publicKey.toBase58());

  const d = loadDemo();
  const markets = [
    { symbol: "DEMO", market: d.market, baseMint: d.baseMint, quoteMint: d.quoteMint, refTicks: d.refTicks },
    ...(JSON.parse(readFileSync(resolve(DEMO_DIR, "markets.json"), "utf8")) as { symbol: string; market: string; baseMint: string; quoteMint: string; refTicks: number }[]),
  ];

  if ((await base.getBalance(bot.publicKey)) < 0.2 * LAMPORTS_PER_SOL)
    await sendAndConfirmTransaction(base, new Transaction().add(SystemProgram.transfer({ fromPubkey: keeper.publicKey, toPubkey: bot.publicKey, lamports: 0.25 * LAMPORTS_PER_SOL })), [keeper]);

  const c = await clientFor(bot);
  const validator = await teeValidatorIdentity();
  for (const m of markets) {
    const market = new PublicKey(m.market);
    if (await base.getAccountInfo(traderPda(market, bot.publicKey))) {
      console.log(m.symbol, "already joined");
      continue;
    }
    const stock = new PublicKey(m.baseMint);
    const usdc = new PublicKey(m.quoteMint);
    const shares = 2_000n * 1_000_000n;
    const dollars = BigInt(Math.round((m.refTicks / 100) * 2_000)) * 1_000_000n;
    const tx = new Transaction();
    for (const mint of [stock, usdc])
      tx.add(createAssociatedTokenAccountIdempotentInstruction(keeper.publicKey, getAssociatedTokenAddressSync(mint, bot.publicKey), bot.publicKey, mint));
    await sendAndConfirmTransaction(base, tx, [keeper]);
    await mintTo(base, keeper, stock, getAssociatedTokenAddressSync(stock, bot.publicKey), keeper, shares);
    await mintTo(base, keeper, usdc, getAssociatedTokenAddressSync(usdc, bot.publicKey), keeper, dollars);
    await c.join(market, stock, usdc, shares, dollars, validator, 60);
    await waitDelegated(traderPda(market, bot.publicKey));
    await c.initTraderPermission(market);
    console.log(m.symbol, "joined");
  }
  console.log("ACTIVITY_SECRET_KEY=<contents of app/.demo/activity.json>");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
