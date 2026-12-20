"use client";

import Link from "next/link";
import { MARKETS, type PracticeMarket } from "@/lib/markets";
import { useTape } from "../useTape";
import { Change, quoteOf } from "./Quote";

function Item({ m }: { m: PracticeMarket }) {
  const snap = useTape(m.market, 4000);
  const q = quoteOf(m, snap);
  return (
    <Link href={`/market/${m.market.toBase58()}`} className="inline-flex items-center gap-2 px-5 hover:text-leaf">
      <span aria-hidden className={`inline-block h-1.5 w-1.5 rounded-full ${q.live ? "bg-fern" : "bg-reed"}`} />
      <b>{m.symbol}</b>
      <span className="tabular-nums">${q.price.toFixed(2)}</span>
      <Change pct={q.pct} />
    </Link>
  );
}

/** A scrolling ticker of every practice market. Pauses on hover. */
export function TickerStrip() {
  if (!MARKETS.length) return null;
  const row = MARKETS.map((m) => <Item key={m.symbol} m={m} />);
  return (
    <div className="ticker border-y-2 border-khaki bg-khaki text-ivory" aria-label="Practice market prices">
      <div className="ticker-track text-[0.82rem] whitespace-nowrap">
        <span className="inline-flex py-1.5">{row}</span>
        <span className="inline-flex py-1.5" aria-hidden>{MARKETS.map((m) => <Item key={m.symbol} m={m} />)}</span>
        <span className="inline-flex py-1.5" aria-hidden>{MARKETS.map((m) => <Item key={m.symbol} m={m} />)}</span>
      </div>
    </div>
  );
}
