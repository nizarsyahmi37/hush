"use client";

import type { PracticeMarket } from "@/lib/markets";
import { change, isLive, type TapeSnap } from "@/lib/tapeStore";

/** Price and change of a practice market (lot = 1 share, tick = $0.01). */
export function quoteOf(m: PracticeMarket, snap: TapeSnap | null) {
  const ticks = snap && snap.lastTicks > 0 ? snap.lastTicks : m.refTicks;
  const c = change(snap?.trades.slice(-60) ?? []);
  return { price: ticks / 100, abs: c.abs / 100, pct: c.pct, live: isLive(snap) };
}

export function Change({ abs, pct, className = "" }: { abs?: number; pct: number; className?: string }) {
  const up = pct >= 0;
  const flat = Math.abs(pct) < 0.005;
  return (
    <span className={`tabular-nums ${flat ? "text-moss" : up ? "text-leaf" : "text-rust"} ${className}`}>
      <span aria-hidden>{flat ? "=" : up ? "▲" : "▼"}</span>
      <span className="sr-only">{flat ? "unchanged" : up ? "up" : "down"}</span>{" "}
      {abs !== undefined && `${up && !flat ? "+" : ""}${abs.toFixed(2)} `}
      {abs !== undefined ? `(${up ? "+" : ""}${pct.toFixed(2)}%)` : `${up ? "+" : ""}${pct.toFixed(2)}%`}
    </span>
  );
}
