/**
 * What a stranger can and cannot see on the Private ER.
 *   npm run demo:peek            (or: npm run demo:peek -- <trader wallet>)
 */
import { Keypair, PublicKey } from "@solana/web3.js";
import { fetchTape } from "../src/lib/client";
import { publicTeeConnection } from "../src/lib/connections";
import { keypairClient } from "../src/lib/keeper";
import { bookPda, tapePda, traderPda } from "../src/lib/pdas";
import { loadDemo, KEEPER_KEY, loadKeypair } from "./common";

async function main() {
  const market = new PublicKey(loadDemo().market);
  const who = process.argv[2] ? new PublicKey(process.argv[2]) : loadKeypair(KEEPER_KEY).publicKey;
  const stranger = await keypairClient(Keypair.generate()); // signed in to the TEE, but not a member of anything
  const show = async (label: string, pda: PublicKey) => {
    const info = await stranger.erConnection.getAccountInfo(pda).catch((e) => `error: ${(e as Error).message}`);
    console.log(`${label.padEnd(28)} ${info && typeof info === "object" ? `READABLE (${info.data.length} bytes)` : `hidden (${info ?? "null"})`}`);
  };
  console.log("Stranger's view of the Private ER, market", market.toBase58(), "\n");
  await show("Tape (public prints)", tapePda(market));
  await show("Book (every sealed order)", bookPda(market));
  await show(`Trader ${who.toBase58().slice(0, 6)}… (balances)`, traderPda(market, who));
  const t = await fetchTape(publicTeeConnection(), market);
  console.log(`\nWhat is public: batch #${t?.batchNo}, last price ${(t?.lastPriceTicks.toNumber() ?? 0) / 100} $/share`);
}
main();
