/**
 * Local alternative to the cron: run the same stateless keeper/maker tick in a loop.
 *   npm run demo:bot
 * Don't run this and the cron (/api/keeper) at the same time.
 */
import { PublicKey } from "@solana/web3.js";
import { keeperTick, keypairClient } from "../src/lib/keeper";
import { KEEPER_KEY, loadDemo, loadKeypair, sleep } from "./common";

const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function main() {
  const keeper = loadKeypair(KEEPER_KEY);
  const d = loadDemo();
  const cfg = {
    market: new PublicKey(d.market),
    refTicks: d.refTicks,
    intervalSlots: d.intervalSlots,
    sessionBatches: d.sessionBatches,
    ttlBatches: 20,
    spread: Number(process.env.MAKER_SPREAD ?? 0.002),
  };
  log("keeper/maker", keeper.publicKey.toBase58(), "market", d.market);
  for (;;) {
    try {
      // Rebuilt each pass: the TEE auth token is cached and refreshed by teeConnection.
      for (const line of await keeperTick(await keypairClient(keeper), keeper, cfg)) log(line);
    } catch (e) {
      log("error:", String((e as Error).message).split("\n")[0]);
    }
    await sleep(2_000);
  }
}
main();
