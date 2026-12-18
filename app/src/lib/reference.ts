/**
 * Real stock prices that the practice markets follow (server only).
 *
 * - With PYTH_API_KEY set, prices come from Pyth (Hermes, US equity feeds).
 * - Without it, from Yahoo Finance's public chart endpoint, which needs no key.
 *   It is unofficial and may be delayed, which is fine for test tokens.
 *
 * The test tokens are not the real shares and are not backed by anything. Only
 * the price the bots quote around follows the real stock.
 */

export type Reference = {
  ticker: string;
  price: number;
  previousClose: number | null;
  /** True while the US regular session is open. */
  open: boolean;
  source: "pyth" | "yahoo";
  at: number;
};

const TTL = 30_000;
const cache = new Map<string, Reference>();
const pythIds = new Map<string, string>();

async function fromPyth(ticker: string, key: string): Promise<Reference | null> {
  let id = pythIds.get(ticker);
  if (!id) {
    const feeds = (await fetch(`https://hermes.pyth.network/v2/price_feeds?query=${ticker}&asset_type=equity`).then((r) => r.json())) as {
      id: string;
      attributes: { symbol: string };
    }[];
    id = feeds.find((f) => f.attributes.symbol === `Equity.US.${ticker}/USD`)?.id;
    if (!id) return null;
    pythIds.set(ticker, id);
  }
  const r = await fetch(`https://hermes.pyth.network/v2/updates/price/latest?ids[]=${id}&parsed=true`, { headers: { Authorization: `Bearer ${key}` } });
  if (!r.ok) return null;
  const p = ((await r.json()) as { parsed: { price: { price: string; expo: number; publish_time: number } }[] }).parsed[0]?.price;
  if (!p) return null;
  const price = Number(p.price) * Math.pow(10, p.expo);
  return { ticker, price, previousClose: null, open: Date.now() / 1000 - p.publish_time < 120, source: "pyth", at: Date.now() };
}

async function fromYahoo(ticker: string): Promise<Reference | null> {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${ticker}?interval=1m&range=1d`, { headers: { "User-Agent": "Mozilla/5.0 (paper-trading demo)" } });
  if (!r.ok) return null;
  const m = ((await r.json()) as {
    chart: { result: { meta: { regularMarketPrice: number; chartPreviousClose?: number; previousClose?: number; currentTradingPeriod: { regular: { start: number; end: number } } } }[] };
  }).chart.result?.[0]?.meta;
  if (!m?.regularMarketPrice) return null;
  const now = Date.now() / 1000;
  const reg = m.currentTradingPeriod.regular;
  return {
    ticker,
    price: m.regularMarketPrice,
    previousClose: m.previousClose ?? m.chartPreviousClose ?? null,
    open: now >= reg.start && now < reg.end,
    source: "yahoo",
    at: Date.now(),
  };
}

export async function referencePrice(ticker: string): Promise<Reference | null> {
  const hit = cache.get(ticker);
  if (hit && Date.now() - hit.at < TTL) return hit;
  const key = process.env.PYTH_API_KEY;
  let ref: Reference | null = null;
  try {
    if (key) ref = await fromPyth(ticker, key);
  } catch {
    ref = null;
  }
  if (!ref) ref = await fromYahoo(ticker).catch(() => null);
  if (ref && key && ref.source === "pyth" && ref.previousClose === null) {
    // Pyth gives no previous close; borrow it for the day's change if we can.
    const y = await fromYahoo(ticker).catch(() => null);
    if (y) ref = { ...ref, previousClose: y.previousClose, open: y.open };
  }
  if (ref) cache.set(ticker, ref);
  return ref ?? hit ?? null;
}
