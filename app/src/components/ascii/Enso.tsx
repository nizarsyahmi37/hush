"use client";

import { useEffect, useRef, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { isLive, subscribeTape } from "@/lib/tapeStore";
import { fmtUsd, sharesPerLot, usdPerShare } from "@/lib/units";
import { useMarketUnits } from "../useMarketUnits";
import { useReducedMotion } from "./useReducedMotion";

/*
 * The ensō clock. One brush-stroke circle, drawn in characters, closes once per
 * batch. When the stroke closes, every sealed order meets at one price, shown in
 * the middle. If shares changed hands, the price breathes once.
 */

const COLS = 29;
const ROWS = 15;
const RX = 12.2; // character cells are about 1.65x taller than wide
const RY = 6.6;
const RAMP = ".·:;=+*%#@"; // light to heavy ink
const GAP = 0.07; // an ensō is never quite closed

type Cell = { ch: string; w: number };

export function draw(progress: number, ripple: number): string {
  const grid: Cell[][] = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => ({ ch: " ", w: -1 })));
  const put = (x: number, y: number, w: number) => {
    const c = Math.round(x), r = Math.round(y);
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return;
    if (w > grid[r][c].w) grid[r][c] = { ch: RAMP[Math.min(RAMP.length - 1, Math.max(0, Math.floor(w * RAMP.length)))], w };
  };
  const cx = (COLS - 1) / 2, cy = (ROWS - 1) / 2;
  const start = -Math.PI * 0.62; // the brush lands upper left
  const steps = 260;
  const span = (1 - GAP) * progress;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * span;
    const a = start + t * Math.PI * 2;
    // Heavy where the brush lands, thinning to a dry tail.
    const w = Math.max(0.05, Math.pow(1 - t / (1 - GAP), 0.8) * 0.95 + 0.05 * Math.sin(t * 40));
    const wobble = 1 + 0.025 * Math.sin(t * 9);
    put(cx + RX * wobble * Math.cos(a), cy + RY * wobble * Math.sin(a), w);
    if (w > 0.45) put(cx + (RX - 1) * wobble * Math.cos(a), cy + (RY - 0.6) * wobble * Math.sin(a), w * 0.7);
    if (w > 0.75) put(cx + (RX + 0.8) * Math.cos(a), cy + (RY + 0.5) * Math.sin(a), w * 0.35);
  }
  if (ripple > 0) {
    // A faint ring spreading outward after a trade.
    const k = 1 + (1 - ripple) * 0.18;
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2;
      const c = Math.round(cx + RX * 1.08 * k * Math.cos(a)), r = Math.round(cy + RY * 1.08 * k * Math.sin(a));
      if (r >= 0 && r < ROWS && c >= 0 && c < COLS && grid[r][c].w < 0 && i % 2 === 0) grid[r][c] = { ch: ripple > 0.5 ? "·" : ".", w: 0 };
    }
  }
  return grid.map((row) => row.map((c) => c.ch).join("")).join("\n");
}

export type TapeState = { batch: number; lastTicks: number; lastPrintBatch: number; lastPrintLots: number; live: boolean };

export function Enso({ market, onTape, compact }: { market: PublicKey; onTape?: (t: TapeState) => void; compact?: boolean }) {
  const units = useMarketUnits(market);
  const reduced = useReducedMotion();
  const [art, setArt] = useState(() => draw(1, 0));
  const [tape, setTape] = useState<TapeState | null>(null);
  const [pulse, setPulse] = useState(0);
  const batchAt = useRef({ batch: -1, at: 0, period: 1100, changedAt: 0 });
  const rippleAt = useRef(0);
  const prevPrint = useRef(0);
  const onTapeRef = useRef(onTape);
  onTapeRef.current = onTape;

  // Follow the shared public tape, read once a second.
  useEffect(
    () =>
      subscribeTape(market, 1000, (t) => {
        const b = batchAt.current;
        if (t.batch !== b.batch) {
          b.batch = t.batch;
          b.at = performance.now();
          b.period = t.period;
          b.changedAt = t.changedAt;
        }
        const last = t.trades[t.trades.length - 1];
        const state: TapeState = {
          batch: t.batch,
          lastTicks: t.lastTicks,
          lastPrintBatch: last ? last.batch : 0,
          lastPrintLots: last ? last.lots : 0,
          live: isLive(t),
        };
        setTape((prev) => {
          if (prev && last && last.slot > prevPrint.current && prevPrint.current > 0) {
            rippleAt.current = performance.now();
            setPulse((n) => n + 1);
          }
          return state;
        });
        if (last) prevPrint.current = Math.max(prevPrint.current, last.slot);
        onTapeRef.current?.(state);
      }),
    [market],
  );

  // Draw the stroke.
  const live = tape?.live ?? false;
  useEffect(() => {
    if (reduced || !live) {
      setArt(draw(1, 0));
      return;
    }
    let raf = 0;
    const frame = () => {
      const b = batchAt.current;
      const now = performance.now();
      const p = Math.min(1, (now - b.at) / b.period);
      const ripple = Math.max(0, 1 - (now - rippleAt.current) / 900);
      setArt(draw(0.04 + 0.96 * p, ripple));
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [reduced, live]);

  const price = tape && tape.lastTicks > 0 && units ? fmtUsd(usdPerShare(tape.lastTicks, units)) : null;
  const justTraded = tape && units && tape.lastPrintBatch > 0 && tape.batch >= tape.lastPrintBatch && tape.batch - tape.lastPrintBatch <= 2;

  return (
    <figure className="flex flex-col items-center">
      <div className="relative select-none" aria-hidden>
        <pre className={`m-0 ${compact ? "text-[6px]" : "text-[clamp(9px,2.6vw,13px)]"} leading-[1.05] ${live ? "text-leaf" : "text-reed"} transition-colors duration-700`}>{art}</pre>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          {live && tape && !compact && <span className="hint mb-1">live price</span>}
          {!compact && <span key={pulse} className={`wide inline-block text-[clamp(18px,5vw,30px)] font-extrabold tabular-nums ${pulse ? "breathe" : ""}`}>{price ?? "."}</span>}
        </div>
      </div>
      {!compact && <figcaption className="mt-6 min-h-[3.5em] text-center" aria-live="polite">
        {!tape && <span className="hint">Listening for the market...</span>}
        {tape && !live && <span className="hint">Waiting for the next tick of the timer. If this stays, the market is on a short break and reopens within a minute or two.</span>}
        {tape && live && (
          <>
            <span className="block font-bold">{price ? `Price now ${price} a share` : "No trades yet. Be the first."}</span>
            <span className="hint block">
              {justTraded && units
                ? `${tape.lastPrintLots * sharesPerLot(units)} shares just traded`
                : "The circle is a one-second timer. When it closes, orders are matched."}
            </span>
          </>
        )}
      </figcaption>}
    </figure>
  );
}
