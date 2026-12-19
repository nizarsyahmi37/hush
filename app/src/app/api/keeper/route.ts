/**
 * One keeper + maker tick for every practice market, run side by side. Call it every minute from an
 * external scheduler (cron-job.org) with `Authorization: Bearer $CRON_SECRET`.
 * Stateless: everything is read from chain on each call.
 */
import { NextResponse } from "next/server";
import { Keypair } from "@solana/web3.js";
import { MARKETS } from "@/lib/markets";
import { referencePrice } from "@/lib/reference";
import { keeperTick, keypairClient } from "@/lib/keeper";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const num = (v: string | undefined, d: number) => (v ? Number(v) : d);

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const url = new URL(req.url);
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? url.searchParams.get("key");
  if (!secret || given !== secret) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const raw = process.env.KEEPER_SECRET_KEY;
  if (!raw || !MARKETS.length) return NextResponse.json({ error: "keeper not configured" }, { status: 503 });
  const keeper = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));

  const started = Date.now();
  let c;
  let activity = null;
  try {
    c = await keypairClient(keeper);
    // Optional second trader that places one small crossing order per tick.
    const act = process.env.ACTIVITY_SECRET_KEY;
    if (act) activity = await keypairClient(Keypair.fromSecretKey(Uint8Array.from(JSON.parse(act))));
  } catch (e) {
    return NextResponse.json({ ok: false, error: String((e as Error).message).split("\n")[0] }, { status: 500 });
  }
  const results = await Promise.all(
    MARKETS.map(async (m) => {
      try {
        // Quote around the real stock's price; fall back to the stored price if it's unavailable.
        const real = await referencePrice(m.symbol).catch(() => null);
        const log = await keeperTick(c, keeper, {
          market: m.market,
          refTicks: real ? Math.round(real.price * 100) : m.refTicks,
          follow: !!real,
          intervalSlots: num(process.env.DEMO_INTERVAL_SLOTS, 100),
          sessionBatches: num(process.env.DEMO_SESSION_BATCHES, 3_600),
          ttlBatches: num(process.env.DEMO_MAKER_TTL, 90), // outlives the 60 s between cron calls
          spread: num(process.env.DEMO_MAKER_SPREAD, 0.002),
        }, activity);
        return { symbol: m.symbol, ok: true, real: real ? { price: real.price, source: real.source, open: real.open } : null, log };
      } catch (e) {
        return { symbol: m.symbol, ok: false, error: String((e as Error).message).split("\n")[0] };
      }
    }),
  );
  const ok = results.every((r) => r.ok);
  return NextResponse.json({ ok, ms: Date.now() - started, markets: results }, { status: ok ? 200 : 500 });
}
