import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { fetchTape } from "@/lib/client";
import { publicTeeConnection } from "@/lib/connections";
import { supabaseAdmin } from "@/lib/supabase";

/**
 * POST /api/prints?market=<pubkey>
 * Copies the public tape from the Private ER into Supabase for charts/history.
 * STUB: call it from a scheduler (e.g. Supabase cron) or from the market page.
 */
export async function POST(req: Request) {
  const market = new URL(req.url).searchParams.get("market");
  if (!market) return NextResponse.json({ error: "market required" }, { status: 400 });
  const db = supabaseAdmin();
  if (!db) return NextResponse.json({ error: "Supabase not configured" }, { status: 501 });

  const tape = await fetchTape(publicTeeConnection(), new PublicKey(market));
  if (!tape) return NextResponse.json({ error: "tape not found on ER" }, { status: 404 });

  const rows = tape.prints
    .filter((p) => !p.batchNo.isZero())
    .map((p) => ({
      market,
      batch_no: Number(p.batchNo.toString()),
      price_ticks: Number(p.priceTicks.toString()),
      volume_lots: Number(p.volumeLots.toString()),
      er_slot: Number(p.slot.toString()),
    }));
  const { error } = await db.from("prints").upsert(rows, { onConflict: "market,batch_no" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ indexed: rows.length, batchNo: tape.batchNo.toString() });
}
