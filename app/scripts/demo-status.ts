/** Print the demo market's public tape and the maker's own (owner-readable) orders. */
import { PublicKey } from "@solana/web3.js";
import { fetchTape } from "../src/lib/client";
import { publicTeeConnection } from "../src/lib/connections";
import { KEEPER_KEY, clientFor, loadDemo, loadKeypair } from "./common";

async function main() {
  const market = new PublicKey(loadDemo().market);
  const t = await fetchTape(publicTeeConnection(), market);
  console.log("batch", t?.batchNo.toString(), "last price ticks", t?.lastPriceTicks.toString());
  for (const p of t?.prints ?? []) if (p.volumeLots.toNumber() > 0) console.log(" print", p.batchNo.toString(), p.priceTicks.toString(), p.volumeLots.toString());
  const c = await clientFor(loadKeypair(KEEPER_KEY));
  console.log("maker orders", await c.myOrders(market));
}
main();
