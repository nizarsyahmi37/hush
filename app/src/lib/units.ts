/**
 * Human units. Mints use 6 decimals (shares and USDC alike).
 * lot_size = base atoms per lot, tick_size = quote atoms per lot per tick.
 */
export const DECIMALS = 6;
const ONE = 10 ** DECIMALS;

export type Units = { lotSize: number; tickSize: number };

export const sharesPerLot = (u: Units) => u.lotSize / ONE;
export const usdPerShare = (ticks: number, u: Units) => (ticks * u.tickSize) / ONE / sharesPerLot(u);
export const ticksFromUsd = (usd: number, u: Units) => Math.round((usd * sharesPerLot(u) * ONE) / u.tickSize);
export const lotsFromShares = (shares: number, u: Units) => Math.round(shares / sharesPerLot(u));

export const fmtUsd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
export const fmtAtoms = (atoms: bigint | number | string, digits = 2) =>
  (Number(atoms) / ONE).toLocaleString("en-US", { maximumFractionDigits: digits });
