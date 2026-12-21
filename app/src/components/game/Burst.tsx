"use client";

import { useMemo } from "react";

const GLYPHS = "*+o.$#%";
const COLORS = ["var(--color-fern)", "var(--color-sun)", "var(--color-coral)", "var(--color-khaki)"];

/** ASCII confetti flying out from the middle of its parent. Re-key it to fire again. */
export function Burst({ count = 22, spread = 150 }: { count?: number; spread?: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
        const r = spread * (0.55 + Math.random() * 0.6);
        return {
          ch: GLYPHS[Math.floor(Math.random() * GLYPHS.length)],
          color: COLORS[i % COLORS.length],
          dx: `${Math.cos(a) * r}px`,
          dy: `${Math.sin(a) * r * 0.75 - 20}px`,
          rot: `${Math.round(Math.random() * 360 - 180)}deg`,
          delay: `${Math.random() * 0.12}s`,
        };
      }),
    [count, spread],
  );
  return (
    <span aria-hidden className="burst pointer-events-none absolute inset-0">
      {bits.map((b, i) => (
        <span
          key={i}
          style={{ color: b.color, animationDelay: b.delay, ["--dx" as string]: b.dx, ["--dy" as string]: b.dy, ["--rot" as string]: b.rot }}
        >
          {b.ch}
        </span>
      ))}
    </span>
  );
}
