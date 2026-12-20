"use client";

import { useCallback, useMemo, useState } from "react";
import type { PublicKey } from "@solana/web3.js";
import { change, type TapeSnap } from "@/lib/tapeStore";
import { fmtUsd, usdPerShare } from "@/lib/units";
import { Enso } from "../ascii/Enso";
import { useMarketUnits } from "../useMarketUnits";
import { useReference } from "../useReference";
import { Change } from "./Quote";
import { PriceChart } from "./PriceChart";
import { TradeTape } from "./TradeTape";

const RANGES = [
  { label: "1m", ms: 60_000 },
  { label: "5m", ms: 300_000 },
  { label: "15m", ms: 900_000 },
  { label: "all", ms: Infinity },
];

/** Quote header, the match timer, the chart with range picker, stats and the trade list. */
export function ChartPanel({ market, snap, name, symbol }: { market: PublicKey; snap: TapeSnap | null; name: string; symbol: string }) {
  const units = useMarketUnits(market);
  const real = useReference(symbol);
  const [range, setRange] = useState(3);
  const usd = useCallback((t: number) => (units ? usdPerShare(t, units) : t / 100), [units]);
  const all = snap?.trades ?? [];
  const trades = useMemo(() => {
    const ms = RANGES[range].ms;
    if (ms === Infinity) return all;
    const cut = Date.now() - ms;
    return all.filter((x) => x.t >= cut);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, range, snap?.fetchedAt]);
  const c = change(trades);
  const px = snap && snap.lastTicks > 0 ? usd(snap.lastTicks) : null;
  const hi = trades.length ? Math.max(...trades.map((x) => usd(x.ticks))) : null;
  const lo = trades.length ? Math.min(...trades.map((x) => usd(x.ticks))) : null;
  const vol = trades.reduce((s, x) => s + x.lots, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="flex flex-wrap items-center gap-2">
            <span className="wide text-lg font-extrabold">{symbol}</span>
            <span className="text-moss">{name}</span>
            <span className="rounded-full border-2 border-khaki bg-sun px-2 text-[0.72rem] font-bold">test token</span>
          </p>
          <p className="wide mt-1 text-[clamp(2rem,6vw,3rem)] leading-none font-extrabold tabular-nums">{px !== null ? fmtUsd(px) : "--"}</p>
          {real && (
            <p className="mt-3 text-sm">
              Follows real {symbol}: <b className="tabular-nums">{fmtUsd(real.price)}</b>
              {real.previousClose ? (
                <>
                  {" "}
                  <Change pct={((real.price - real.previousClose) / real.previousClose) * 100} className="font-bold" /> today
                </>
              ) : null}
              <span className="text-moss">, US market {real.open ? "open" : "closed"}{real.open ? "" : ". Here it keeps trading."}</span>
            </p>
          )}
          <p className="mt-2 text-sm font-bold">
            <Change abs={usd(c.abs)} pct={c.pct} /> <span className="font-normal text-moss">over the last {RANGES[range].label === "all" ? `${trades.length} trades` : RANGES[range].label.replace("m", " min")}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Enso market={market} compact />
          <p className="hint max-w-[14ch] text-[0.76rem] leading-snug">Next match when the circle closes, about every second.</p>
        </div>
      </div>

      <div className="panel p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-4">
          <p className="font-bold">Price</p>
          <div className="flex gap-1" role="group" aria-label="Chart range">
            {RANGES.map((r, i) => (
              <button key={r.label} className="pill" aria-pressed={range === i} onClick={() => setRange(i)}>{r.label}</button>
            ))}
          </div>
        </div>
        <PriceChart key={range} trades={trades} usd={usd} />
        <dl className="mt-4 grid grid-cols-2 gap-3 border-t-2 border-dashed border-reed pt-4 text-sm sm:grid-cols-4">
          <Stat k="high" v={hi !== null ? fmtUsd(hi) : "--"} />
          <Stat k="low" v={lo !== null ? fmtUsd(lo) : "--"} />
          <Stat k="shares traded" v={vol.toLocaleString("en-US")} />
          <Stat k="matches" v={trades.length.toLocaleString("en-US")} />
        </dl>
      </div>

      <div className="panel p-4 sm:p-5">
        <p className="font-bold">Recent trades</p>
        <p className="hint mb-3">Everyone matched in the same second got the same price. Includes trades between our two labelled practice bots, which keep the market moving when nobody else is around.</p>
        <TradeTape trades={all} usd={usd} />
      </div>
    </div>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="hint">{k}</dt>
      <dd className="font-bold tabular-nums">{v}</dd>
    </div>
  );
}
