"use client";

import Link from "next/link";
import type { PracticeMarket } from "@/lib/markets";
import { Change, quoteOf } from "./market/Quote";
import { Sparkline } from "./market/Sparkline";
import { useReference } from "./useReference";
import { useTape } from "./useTape";

/** One practice stock on the home page: live price, change, sparkline and the real price it follows. */
export function MarketCard({ m }: { m: PracticeMarket }) {
  const snap = useTape(m.market, 4000);
  const q = quoteOf(m, snap);
  const real = useReference(m.symbol);
  return (
    <Link
      href={`/market/${m.market.toBase58()}`}
      className="group block h-full rounded-[16px] border-2 border-khaki bg-cream p-4 shadow-[0_4px_0_var(--color-khaki)] transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-1 active:shadow-none"
    >
      <span className="flex items-start justify-between gap-3">
        <span>
          <span className="wide block text-lg leading-tight font-extrabold">{m.symbol}</span>
          <span className="hint block">{m.name}</span>
        </span>
        <span className="text-right">
          <span className="block text-lg font-bold tabular-nums">${q.price.toFixed(2)}</span>
          <Change pct={q.pct} className="text-sm font-bold" />
        </span>
      </span>
      <span className="mt-3 flex items-end justify-between gap-3">
        <span className="text-sm">
          {m.about}
          {real && <span className="hint block">Real {m.symbol}: ${real.price.toFixed(2)}, market {real.open ? "open" : "closed"}</span>}
        </span>
        <Sparkline trades={snap?.trades ?? []} />
      </span>
      <span className="hint mt-2 flex items-center gap-1.5">
        <span aria-hidden className={`inline-block h-2 w-2 rounded-full ${q.live ? "bg-fern" : "bg-reed"}`} />
        {q.live ? "trading now" : snap ? "on a short break" : "checking"}
        <span className="ml-auto font-bold text-khaki transition-transform group-hover:translate-x-1">trade</span>
      </span>
    </Link>
  );
}
