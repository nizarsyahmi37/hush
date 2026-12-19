import { PublicKey } from "@solana/web3.js";

// Literal process.env reads so Next.js inlines them into the browser bundle.
const key = (v: string | undefined) => {
  try {
    return v ? new PublicKey(v) : null;
  } catch {
    return null;
  }
};

/** The public demo market run by the maker/keeper bot (devnet, test tokens only). */
export const DEMO = {
  market: key(process.env.NEXT_PUBLIC_DEMO_MARKET),
  baseMint: key(process.env.NEXT_PUBLIC_DEMO_BASE_MINT),
  quoteMint: key(process.env.NEXT_PUBLIC_DEMO_QUOTE_MINT),
  symbol: process.env.NEXT_PUBLIC_DEMO_SYMBOL || "TSLA",
};

export const isDemo = (market: PublicKey) => !!DEMO.market && DEMO.market.equals(market);
