"use client";

import { useMemo, useRef, useState } from "react";
import type { Trade } from "@/lib/tapeStore";
import { fmtUsd } from "@/lib/units";

const W = 720;
const H = 260;
const VOL_H = 46;
const PAD = { l: 8, r: 64, t: 14, b: 22 };

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });

/** Line chart of matched prices with volume bars and a hover crosshair. */
export function PriceChart({ trades, usd }: { trades: Trade[]; usd: (ticks: number) => number }) {
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  const g = useMemo(() => {
    if (trades.length < 2) return null;
    // Evenly spaced trade by trade: matches can be seconds or minutes apart.
    const t0 = trades[0].t;
    const t1 = trades[trades.length - 1].t;
    const n = trades.length - 1;
    const prices = trades.map((x) => usd(x.ticks));
    let lo = Math.min(...prices);
    let hi = Math.max(...prices);
    const padY = Math.max((hi - lo) * 0.15, hi * 0.002);
    lo -= padY;
    hi += padY;
    const maxVol = Math.max(...trades.map((x) => x.lots));
    const plotH = H - PAD.t - PAD.b - VOL_H;
    const x = (i: number) => PAD.l + (i / n) * (W - PAD.l - PAD.r);
    const y = (p: number) => PAD.t + (1 - (p - lo) / (hi - lo)) * plotH;
    const pts = trades.map((_, i) => [x(i), y(prices[i])] as const);
    const line = pts.map(([a, b], i) => `${i ? "L" : "M"}${a.toFixed(1)},${b.toFixed(1)}`).join("");
    const area = `${line}L${pts[pts.length - 1][0].toFixed(1)},${PAD.t + plotH}L${pts[0][0].toFixed(1)},${PAD.t + plotH}Z`;
    const up = prices[prices.length - 1] >= prices[0];
    const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => lo + (hi - lo) * f);
    const bars = trades.map((tr, i) => {
      const h = Math.max(2, (tr.lots / maxVol) * (VOL_H - 6));
      return { x: pts[i][0], h, w: Math.max(2, Math.min(10, ((W - PAD.l - PAD.r) / Math.max(n, 1)) * 0.6)), up: i === 0 || prices[i] >= prices[i - 1] };
    });
    return { pts, line, area, up, grid, y, bars, prices, plotH, t0, t1 };
  }, [trades, usd]);

  if (!g)
    return (
      <div className="flex h-[260px] items-center justify-center rounded-[12px] border-2 border-dashed border-reed text-center">
        <p className="hint max-w-[36ch]">The chart fills in as trades happen. Keep this page open, or place an order to make one.</p>
      </div>
    );

  const color = g.up ? "var(--color-leaf)" : "var(--color-rust)";
  const last = g.pts[g.pts.length - 1];
  const h = hover !== null ? hover : null;

  const onMove = (e: React.PointerEvent) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    for (let i = 1; i < g.pts.length; i++) if (Math.abs(g.pts[i][0] - px) < Math.abs(g.pts[best][0] - px)) best = i;
    setHover(best);
  };

  return (
    <div className="relative">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full touch-none select-none"
        role="img"
        aria-label={`Price chart. ${trades.length} trades, from ${fmtUsd(g.prices[0])} to ${fmtUsd(g.prices[g.prices.length - 1])}.`}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={g.up ? "var(--color-fern)" : "var(--color-coral)"} stopOpacity="0.35" />
            <stop offset="1" stopColor={g.up ? "var(--color-fern)" : "var(--color-coral)"} stopOpacity="0" />
          </linearGradient>
        </defs>
        {g.grid.map((p, i) => (
          <g key={i}>
            <line x1={PAD.l} x2={W - PAD.r} y1={g.y(p)} y2={g.y(p)} stroke="var(--color-reed)" strokeDasharray="3 5" />
            <text x={W - PAD.r + 8} y={g.y(p) + 4} fontSize="11" fill="var(--color-moss)">{p.toFixed(2)}</text>
          </g>
        ))}
        {g.bars.map((b, i) => (
          <rect key={i} x={b.x - b.w / 2} y={H - PAD.b - b.h} width={b.w} height={b.h} rx={1} fill={b.up ? "var(--color-fern)" : "var(--color-coral)"} opacity={h === i ? 1 : 0.6} />
        ))}
        <path d={g.area} fill="url(#area)" />
        <path d={g.line} fill="none" stroke={color} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" className="chart-draw" />
        <line x1={PAD.l} x2={W - PAD.r} y1={last[1]} y2={last[1]} stroke={color} strokeDasharray="2 3" opacity={0.6} />
        <rect x={W - PAD.r + 2} y={last[1] - 10} width={PAD.r - 4} height={20} rx={5} fill={color} />
        <text x={W - PAD.r + 8} y={last[1] + 4} fontSize="11" fontWeight="700" fill="var(--color-ivory)">{g.prices[g.prices.length - 1].toFixed(2)}</text>
        <circle cx={last[0]} cy={last[1]} r={4} fill={color} className="live-dot" />
        <text x={PAD.l} y={H - 5} fontSize="10" fill="var(--color-moss)">{clock(g.t0)}</text>
        <text x={W - PAD.r} y={H - 5} fontSize="10" fill="var(--color-moss)" textAnchor="end">{clock(g.t1)}</text>
        {h !== null && (
          <g pointerEvents="none">
            <line x1={g.pts[h][0]} x2={g.pts[h][0]} y1={PAD.t} y2={H - PAD.b} stroke="var(--color-khaki)" strokeDasharray="2 3" />
            <circle cx={g.pts[h][0]} cy={g.pts[h][1]} r={5} fill="var(--color-cream)" stroke="var(--color-khaki)" strokeWidth={2} />
          </g>
        )}
      </svg>
      {h !== null && (
        <div
          className="pointer-events-none absolute top-1 rounded-[10px] border-2 border-khaki bg-cream px-3 py-1.5 text-sm shadow-[0_3px_0_var(--color-khaki)]"
          style={{ left: `clamp(0px, calc(${(g.pts[h][0] / W) * 100}% - 5rem), calc(100% - 10rem))` }}
        >
          <b className="tabular-nums">{fmtUsd(g.prices[h])}</b>
          <span className="hint block">
            {trades[h].lots} shares, {clock(trades[h].t)}
          </span>
        </div>
      )}
    </div>
  );
}
