/*
 * The practice game. Everything here is derived from the trader's own order
 * history (kept in the browser), so it needs no server and can't be gamed by
 * anyone but yourself. You rise from intern to market legend.
 */

export type GameOrder = {
  seq: string;
  side: "bid" | "ask";
  shares: number;
  limitUsd: number;
  filledShares: number;
  avgUsd: number;
  outcome: "filled" | "partly filled" | "cancelled" | "expired";
};

export const LEVELS = [
  { name: "Intern", xp: 0, art: "-" },
  { name: "Analyst", xp: 40, art: "=" },
  { name: "Associate", xp: 100, art: ">" },
  { name: "Trader", xp: 200, art: ">>" },
  { name: "Senior Trader", xp: 350, art: "$" },
  { name: "Portfolio Manager", xp: 550, art: "$$" },
  { name: "Partner", xp: 800, art: "$$$" },
  { name: "Market Legend", xp: 1200, art: "*$*" },
] as const;

export type Badge = { id: string; name: string; how: string; glyph: string };

export const BADGES: Badge[] = [
  { id: "seal", name: "First order", how: "Place your first order", glyph: "[#]" },
  { id: "fill", name: "First match", how: "Get an order matched", glyph: "(+)" },
  { id: "bargain", name: "Bargain", how: "Get a better price than you asked for", glyph: "<$>" },
  { id: "both", name: "Both sides", how: "Buy once and sell once", glyph: "<->" },
  { id: "change", name: "Change of heart", how: "Cancel an order before it fills", glyph: "(x)" },
  { id: "streak", name: "Hot streak", how: "Get 3 orders matched in a row", glyph: ">>>" },
  { id: "five", name: "High five", how: "Get 5 orders matched", glyph: "|5|" },
  { id: "flip", name: "Buy low, sell high", how: "Sell above a price you bought at", glyph: "/^\\" },
];

export const XP = { seal: 5, fill: 15, perShare: 2, perDimeSaved: 1, badge: 25 };

const savedUsd = (h: GameOrder) => Math.max(0, (h.side === "bid" ? h.limitUsd - h.avgUsd : h.avgUsd - h.limitUsd) * h.filledShares);

export type GameState = {
  xp: number;
  level: number;
  levelName: string;
  levelArt: string;
  intoLevel: number; // xp earned inside this level
  levelSpan: number; // xp this level needs, 0 at the top
  nextName: string | null;
  streak: number;
  fills: number;
  saved: number;
  earned: Set<string>;
};

/** history is newest first; openCount is orders currently sealed. */
export function gameState(history: GameOrder[], openCount: number): GameState {
  const fills = history.filter((h) => h.filledShares > 0);
  let streak = 0;
  for (const h of history) {
    if (h.outcome === "cancelled") continue; // cancelling doesn't break a streak
    if (h.filledShares > 0) streak++;
    else break;
  }
  let best = 0;
  let run = 0;
  for (const h of [...history].reverse()) {
    if (h.outcome === "cancelled") continue;
    run = h.filledShares > 0 ? run + 1 : 0;
    best = Math.max(best, run);
  }
  const saved = fills.reduce((s, h) => s + savedUsd(h), 0);
  const buys = fills.filter((h) => h.side === "bid");
  const sells = fills.filter((h) => h.side === "ask");
  const minBuy = buys.length ? Math.min(...buys.map((b) => b.avgUsd)) : Infinity;

  const earned = new Set<string>();
  if (history.length + openCount > 0) earned.add("seal");
  if (fills.length) earned.add("fill");
  if (fills.some((h) => savedUsd(h) >= 0.01)) earned.add("bargain");
  if (buys.length && sells.length) earned.add("both");
  if (history.some((h) => h.outcome === "cancelled")) earned.add("change");
  if (best >= 3) earned.add("streak");
  if (fills.length >= 5) earned.add("five");
  if (sells.some((s) => s.avgUsd > minBuy + 0.005)) earned.add("flip");

  const xp = Math.round(
    (history.length + openCount) * XP.seal +
      fills.length * XP.fill +
      fills.reduce((s, h) => s + h.filledShares, 0) * XP.perShare +
      Math.floor(saved * 10) * XP.perDimeSaved +
      earned.size * XP.badge,
  );
  let level = 0;
  while (level + 1 < LEVELS.length && xp >= LEVELS[level + 1].xp) level++;
  const here = LEVELS[level];
  const next = LEVELS[level + 1];
  return {
    xp,
    level,
    levelName: here.name,
    levelArt: here.art,
    intoLevel: xp - here.xp,
    levelSpan: next ? next.xp - here.xp : 0,
    nextName: next?.name ?? null,
    streak,
    fills: fills.length,
    saved,
    earned,
  };
}

/** XP one finished order earned on its own (for the floating "+XP"). */
export function xpFor(h: GameOrder): number {
  if (h.filledShares <= 0) return 0;
  return Math.round(XP.fill + h.filledShares * XP.perShare + Math.floor(savedUsd(h) * 10) * XP.perDimeSaved);
}

/** An ASCII meter: [######------] */
export function meter(frac: number, width = 16, on = "#", off = "-") {
  const k = Math.max(0, Math.min(width, Math.round(frac * width)));
  return on.repeat(k) + off.repeat(width - k);
}
