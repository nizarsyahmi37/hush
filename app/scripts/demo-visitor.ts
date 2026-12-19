/**
 * Smoke test of the visitor path against a running app and bot:
 * faucet -> one-transaction join -> owner-only permission -> buy from the maker -> claim.
 *   APP_URL=http://localhost:3000 npm run demo:visitor
 */
import { Keypair, PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { fetchTape } from "../src/lib/client";
import { publicTeeConnection, teeValidatorIdentity } from "../src/lib/connections";
import { clientFor, loadDemo, sleep } from "./common";

async function main() {
  const app = process.env.APP_URL ?? "http://localhost:3000";
  // MARKET_JSON picks another practice market, e.g. one entry of .demo/markets.json
  const cfg = process.env.MARKET_JSON ? { ...loadDemo(), ...JSON.parse(process.env.MARKET_JSON) } : loadDemo();
  const market = new PublicKey(cfg.market);
  const baseMint = new PublicKey(cfg.baseMint);
  const quoteMint = new PublicKey(cfg.quoteMint);
  const me = Keypair.generate();
  console.log("visitor", me.publicKey.toBase58());

  const res = await fetch(`${app}/api/faucet`, { method: "POST", body: JSON.stringify({ wallet: me.publicKey.toBase58(), market: cfg.market }) });
  console.log("faucet", res.status, await res.json());
  if (!res.ok) process.exit(1);

  const c = await clientFor(me);
  const bal = async (m: PublicKey) => BigInt((await c.baseConnection.getTokenAccountBalance(getAssociatedTokenAddressSync(m, me.publicKey))).value.amount);
  console.log("join", await c.join(market, baseMint, quoteMint, await bal(baseMint), await bal(quoteMint), await teeValidatorIdentity()));
  await c.waitTraderOnEr(market);
  await c.initTraderPermission(market);

  const tape = await fetchTape(publicTeeConnection(), market);
  const ref = tape!.lastPriceTicks.toNumber() || cfg.refTicks;
  const px = Math.round(ref * 1.01); // marketable buy: crosses the maker's ask
  const { sig } = await c.placeOrder(market, "bid", px, 2, 10);
  console.log("bid 2 @", px, sig);

  for (let i = 0; i < 20; i++) {
    await sleep(1500);
    await c.syncReceipts(market);
    const o = (await c.myOrders(market))[0];
    if (o && !o.open) {
      console.log("order done, filled", o.filledLots, "settled quote", o.settledQuote.toString());
      await c.claim(market, o.slot);
      const t = await c.fetchTraderEr(market);
      console.log("free base", t!.freeBase.toString(), "free quote", t!.freeQuote.toString());
      return;
    }
  }
  throw new Error("order still open after 30s");
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
