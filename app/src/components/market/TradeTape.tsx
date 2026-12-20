"use client";

import type { Trade } from "@/lib/tapeStore";
import { fmtUsd } from "@/lib/units";

/** The latest matches: time, price, shares. Each row is one second's match. */
export function TradeTape({ trades, usd, rows = 10 }: { trades: Trade[]; usd: (ticks: number) => number; rows?: number }) {
  const recent = trades.slice(-rows - 1);
  const list = recent.slice(1).map((t, i) => ({ t, up: t.ticks >= recent[i].ticks })).reverse();
  if (!trades.length) return <p className="hint">No trades yet in this session.</p>;
  if (!list.length) list.push({ t: trades[0], up: true });
  return (
    <table className="w-full text-sm tabular-nums">
      <thead>
        <tr className="hint text-left">
          <th className="pb-2 font-normal">time</th>
          <th className="pb-2 text-right font-normal">price</th>
          <th className="pb-2 text-right font-normal">shares</th>
        </tr>
      </thead>
      <tbody>
        {list.map(({ t, up }, i) => (
          <tr key={t.slot} className={i === 0 ? "flash" : ""}>
            <td className="py-1 text-moss">{new Date(t.t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" })}</td>
            <td className={`py-1 text-right font-bold ${up ? "text-leaf" : "text-rust"}`}>
              <span aria-hidden className="mr-1">{up ? "▲" : "▼"}</span>
              {fmtUsd(usd(t.ticks))}
            </td>
            <td className="py-1 text-right">{t.lots}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
