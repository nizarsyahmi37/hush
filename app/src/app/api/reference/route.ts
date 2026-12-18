/**
 * GET /api/reference: the real stock prices the practice markets follow.
 * Public, cached for 30 s at the edge.
 */
import { NextResponse } from "next/server";
import { MARKETS } from "@/lib/markets";
import { referencePrice } from "@/lib/reference";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const out = await Promise.all(MARKETS.map(async (m) => [m.symbol, await referencePrice(m.symbol).catch(() => null)] as const));
  return NextResponse.json(Object.fromEntries(out), { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } });
}
