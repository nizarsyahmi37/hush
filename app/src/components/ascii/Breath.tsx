"use client";

import { useEffect, useState } from "react";

const FRAMES = ["·  ", "·· ", "···", " ··", "  ·", "   "];

/** A three-dot breath for "working on it". */
export function Breath({ className = "" }: { className?: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((n) => (n + 1) % FRAMES.length), 160);
    return () => clearInterval(id);
  }, []);
  return (
    <span aria-hidden className={`inline-block w-[3ch] whitespace-pre ${className}`}>
      {FRAMES[i]}
    </span>
  );
}
