"use client";

import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { ChartPanel } from "@/components/market/ChartPanel";
import { Change, quoteOf } from "@/components/market/Quote";
import { TradeFlow } from "@/components/TradeFlow";
import { useTape } from "@/components/useTape";
import { MARKETS, findMarket, type PracticeMarket } from "@/lib/markets";

const GUIDE = [
  ["Left:", "the live price chart and every recent trade. Prices follow the real stock, then move as players and the bots trade."],
  ["Right:", "your practice account. Get free test money, then place buy or sell orders."],
  ["The circle", "is a one-second timer. When it closes, all waiting orders are matched at one price."],
];

function Tab({ m, here }: { m: PracticeMarket; here: boolean }) {
  const snap = useTape(m.market, 4000);
  const q = quoteOf(m, snap);
  return (
    <Link
      href={`/market/${m.market.toBase58()}`}
      aria-current={here ? "page" : undefined}
      className={`flex shrink-0 flex-col rounded-[12px] border-2 px-3 py-1.5 text-sm transition-transform duration-200 hover:-translate-y-0.5 ${
        here ? "border-khaki bg-khaki text-ivory [&_.text-leaf]:text-fern [&_.text-rust]:text-coral [&_.text-moss]:text-reed" : "border-reed bg-cream"
      }`}
    >
      <span className="flex items-baseline justify-between gap-4">
        <b>{m.symbol}</b>
        <span className="tabular-nums">${q.price.toFixed(2)}</span>
      </span>
      <Change pct={q.pct} className="text-[0.75rem]" />
    </Link>
  );
}

export default function MarketPage({ params }: { params: Promise<{ market: string }> }) {
  const { market } = use(params);
  const [guide, setGuide] = useState(false);
  const key = useMemo(() => {
    try {
      return new PublicKey(market);
    } catch {
      return null;
    }
  }, [market]);
  const snap = useTape(key, 1000);
  useEffect(() => setGuide(localStorage.getItem("ma.guide.hidden") !== "1"), []);
  if (!key) return <p>That isn&apos;t a market address. Check it and try again.</p>;
  const pm = findMarket(key);

  return (
    <div>
      <nav aria-label="Stocks" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
        {MARKETS.map((m) => (
          <Tab key={m.symbol} m={m} here={m.market.equals(key)} />
        ))}
      </nav>

      {guide && (
        <aside className="settle mt-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-2 rounded-[14px] border-2 border-dashed border-khaki px-4 py-3 text-sm">
          <p className="font-bold">New here?</p>
          <ul className="min-w-0 flex-1 space-y-1">
            {GUIDE.map(([a, b]) => (
              <li key={a}><b>{a}</b> {b}</li>
            ))}
          </ul>
          <button
            className="ab ab-quiet"
            onClick={() => {
              localStorage.setItem("ma.guide.hidden", "1");
              setGuide(false);
            }}
          >
            got it
          </button>
        </aside>
      )}

      <div className="mt-8">
        <TradeFlow
          market={key}
          lastTicks={snap?.lastTicks ?? 0}
          practice={pm}
          chart={<ChartPanel market={key} snap={snap} name={pm?.name ?? key.toBase58().slice(0, 8)} symbol={pm?.symbol ?? "Market"} />}
        />
      </div>
      {!guide && (
        <p className="mt-16 text-center">
          <button className="link hint" onClick={() => setGuide(true)}>show the guide again</button>
        </p>
      )}
    </div>
  );
}
