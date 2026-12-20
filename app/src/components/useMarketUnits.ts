"use client";

import { useEffect, useState } from "react";
import { Program } from "@coral-xyz/anchor";
import type { PublicKey } from "@solana/web3.js";
import idl from "@/lib/idl/batch_auction.json";
import type { BatchAuction } from "@/lib/idl/batch_auction";
import { baseConnection } from "@/lib/connections";
import type { Units } from "@/lib/units";

/** Lot and tick size of a market (public, read from Solana). */
export function useMarketUnits(market: PublicKey) {
  const [units, setUnits] = useState<(Units & { baseMint: PublicKey; quoteMint: PublicKey }) | null>(null);
  useEffect(() => {
    const program = new Program<BatchAuction>(idl as BatchAuction, { connection: baseConnection() });
    program.account.market
      .fetch(market)
      .then((m) => setUnits({ lotSize: m.lotSize.toNumber(), tickSize: m.tickSize.toNumber(), baseMint: m.baseMint, quoteMint: m.quoteMint }))
      .catch(() => setUnits(null));
  }, [market]);
  return units;
}
