"use client";

import { useEffect, useState } from "react";
import type { PublicKey } from "@solana/web3.js";
import { subscribeTape, type TapeSnap } from "@/lib/tapeStore";

/** The market's public tape, shared across every widget on the page. */
export function useTape(market: PublicKey | null, every = 1000) {
  const [snap, setSnap] = useState<TapeSnap | null>(null);
  const key = market?.toBase58();
  useEffect(() => {
    if (!market) return;
    setSnap(null);
    return subscribeTape(market, every, setSnap);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, every]);
  return snap;
}
