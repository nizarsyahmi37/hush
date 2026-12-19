import { PublicKey } from "@solana/web3.js";
import { DEMO } from "./demo";

/**
 * The practice markets. All are on Solana devnet, run by the demo keeper, and
 * share one test-USDC mint, so a starter pack's dollars work in every market.
 * Each one is a test token whose price follows a real US stock (see
 * lib/reference.ts). The tokens are not the real shares.
 */
export type PracticeMarket = {
  /** Real ticker the price follows. Also the symbol shown in the app. */
  symbol: string;
  name: string;
  about: string;
  market: PublicKey;
  baseMint: PublicKey;
  quoteMint: PublicKey;
  /** Fallback price when no real price is available, in ticks of $0.01. */
  refTicks: number;
  art: string;
};

const pk = (s: string) => new PublicKey(s);
const QUOTE = "3m3v8VksFNniAwmmCMadrgi4jpVKhKBYCbAvDjVmbTPh";

export const MARKETS: PracticeMarket[] = [
  ...(DEMO.market && DEMO.baseMint && DEMO.quoteMint
    ? [
        {
          symbol: "TSLA",
          name: "Tesla",
          about: "Test token priced like Tesla stock.",
          market: DEMO.market,
          baseMint: DEMO.baseMint,
          quoteMint: DEMO.quoteMint,
          refTicks: 39_154,
          art: "[T]",
        },
      ]
    : []),
  {
    symbol: "NVDA",
    name: "NVIDIA",
    about: "Test token priced like NVIDIA stock.",
    market: pk("8oUWMFb8BCwAmMTczqFCSpr3ggvR2g7w9z1F1ikrBBRV"),
    baseMint: pk("FbF5C4mAsTvnisUCX2UeHxEExh7gPVwtHt98DSpotKLn"),
    quoteMint: pk(QUOTE),
    refTicks: 14_144,
    art: "[N]",
  },
  {
    symbol: "AAPL",
    name: "Apple",
    about: "Test token priced like Apple stock.",
    market: pk("DoVKFjMgTx3ApcQJkAWCBR3Nmcg2KfhmScvqo4e1sfHW"),
    baseMint: pk("9LQrncoo4jWbR5hFfi7FVqqQqeCXAiDB91oEVntHQPdG"),
    quoteMint: pk(QUOTE),
    refTicks: 34_201,
    art: "[A]",
  },
  {
    symbol: "F",
    name: "Ford",
    about: "Test token priced like Ford stock. The cheapest shares.",
    market: pk("B45Pd5MHYgZGG4HVxVmmVXKBfsj3HFhrG6xs8oSwqjrS"),
    baseMint: pk("BN5XWxqeix5hJHdrse4Bb211o5y5Cr6k6f1FJGPJgfsi"),
    quoteMint: pk(QUOTE),
    refTicks: 1_250,
    art: "[F]",
  },
];

export const findMarket = (m: PublicKey | string) => {
  const s = typeof m === "string" ? m : m.toBase58();
  return MARKETS.find((x) => x.market.toBase58() === s) ?? null;
};
