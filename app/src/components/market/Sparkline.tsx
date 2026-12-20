"use client";

import type { Trade } from "@/lib/tapeStore";

/** A tiny price line for cards and lists. */
export function Sparkline({ trades, w = 120, h = 36 }: { trades: Trade[]; w?: number; h?: number }) {
  const pts = trades.slice(-60);
  if (pts.length < 2) return <svg width={w} height={h} aria-hidden><line x1={0} x2={w} y1={h / 2} y2={h / 2} stroke="var(--color-reed)" strokeDasharray="3 4" /></svg>;
  const ps = pts.map((p) => p.ticks);
  const lo = Math.min(...ps);
  const hi = Math.max(...ps);
  const span = hi - lo || 1;
  const d = ps.map((p, i) => `${i ? "L" : "M"}${((i / (ps.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 3 - ((p - lo) / span) * (h - 6)).toFixed(1)}`).join("");
  const up = ps[ps.length - 1] >= ps[0];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      <path d={d} fill="none" stroke={up ? "var(--color-leaf)" : "var(--color-rust)"} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
