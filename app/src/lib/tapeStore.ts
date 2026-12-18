"use client";

import type { PublicKey } from "@solana/web3.js";
import { fetchTape } from "./client";
import { publicTeeConnection } from "./connections";

/**
 * One shared poller per market for the public Tape (clearing price + volume of
 * each matched batch). Every chart, ticker and timer on the page subscribes
 * here, so a market is read at most once per interval however many widgets
 * show it. New prints are kept in a local history (per browser) so charts
 * cover more than the 32 prints the on-chain ring buffer holds.
 */

export type Trade = { slot: number; batch: number; ticks: number; lots: number; t: number };
export type TapeSnap = {
  batch: number;
  lastTicks: number;
  /** ms timestamp when the batch number last changed (the market is live if recent). */
  changedAt: number;
  /** Measured ms per batch. */
  period: number;
  /** Oldest first. */
  trades: Trade[];
  fetchedAt: number;
};

type Sub = { every: number; cb: (s: TapeSnap) => void };
type Entry = { subs: Set<Sub>; timer: ReturnType<typeof setInterval> | null; every: number; snap: TapeSnap | null; slotNow?: number; slotAt?: number; busy: boolean };

const SLOT_MS = 10; // devnet-tee: 100 slots per ~1 s batch
const KEEP = 400;
const entries = new Map<string, Entry>();
const histKey = (m: string) => `ma.tape.v2.${m}`;

function loadHistory(m: string): Trade[] {
  try {
    return JSON.parse(localStorage.getItem(histKey(m)) ?? "[]");
  } catch {
    return [];
  }
}

async function poll(m: string, market: PublicKey, e: Entry) {
  if (e.busy) return;
  e.busy = true;
  try {
    const conn = publicTeeConnection();
    if (e.slotNow === undefined) {
      e.slotNow = await conn.getSlot().catch(() => undefined);
      e.slotAt = Date.now();
    }
    const t = await fetchTape(conn, market);
    if (!t) return;
    const now = Date.now();
    const prev = e.snap;
    const batch = t.batchNo.toNumber();
    let changedAt = prev?.changedAt ?? 0;
    let period = prev?.period ?? 1000;
    if (!prev || batch !== prev.batch) {
      if (prev && batch > prev.batch && prev.changedAt) period = Math.min(2500, Math.max(400, (now - prev.changedAt) / (batch - prev.batch)));
      changedAt = prev ? now : 0;
    }
    const known = new Map((prev?.trades ?? loadHistory(m)).map((x) => [x.slot, x]));
    const slotNowEst = e.slotNow !== undefined ? e.slotNow + (now - (e.slotAt ?? now)) / SLOT_MS : undefined;
    let added = false;
    for (const p of t.prints) {
      if (p.batchNo.isZero() || p.volumeLots.isZero()) continue;
      const slot = p.slot.toNumber();
      if (known.has(slot)) continue;
      const age = slotNowEst !== undefined ? Math.max(0, (slotNowEst - slot) * SLOT_MS) : (batch - p.batchNo.toNumber()) * period;
      known.set(slot, { slot, batch: p.batchNo.toNumber(), ticks: p.priceTicks.toNumber(), lots: p.volumeLots.toNumber(), t: Math.round(now - age) });
      added = true;
    }
    let trades = [...known.values()].sort((a, b) => a.slot - b.slot).slice(-KEEP);
    // A jump of more than 15% between two matches means the market's reference
    // changed (for example when it switched to following a real stock): only
    // keep the trades since then, so charts and % changes aren't distorted.
    for (let i = trades.length - 1; i > 0; i--) {
      if (Math.abs(trades[i].ticks - trades[i - 1].ticks) / trades[i].ticks > 0.15) {
        trades = trades.slice(i);
        break;
      }
    }
    if (added) localStorage.setItem(histKey(m), JSON.stringify(trades));
    e.snap = { batch, lastTicks: t.lastPriceTicks.toNumber(), changedAt, period, trades, fetchedAt: now };
    for (const s of e.subs) s.cb(e.snap);
  } catch {
    // between sessions or unreachable: subscribers keep the last snapshot
  } finally {
    e.busy = false;
  }
}

function reschedule(m: string, market: PublicKey, e: Entry) {
  const every = Math.min(...[...e.subs].map((s) => s.every));
  if (e.timer && every === e.every) return;
  if (e.timer) clearInterval(e.timer);
  e.every = every;
  e.timer = setInterval(() => poll(m, market, e), every);
}

export function subscribeTape(market: PublicKey, every: number, cb: (s: TapeSnap) => void) {
  const m = market.toBase58();
  let e = entries.get(m);
  if (!e) {
    e = { subs: new Set(), timer: null, every: Infinity, snap: null, busy: false };
    entries.set(m, e);
  }
  const sub = { every, cb };
  e.subs.add(sub);
  reschedule(m, market, e);
  if (e.snap) cb(e.snap);
  else poll(m, market, e);
  return () => {
    e.subs.delete(sub);
    if (!e.subs.size) {
      if (e.timer) clearInterval(e.timer);
      entries.delete(m);
    } else reschedule(m, market, e);
  };
}

export const isLive = (s: TapeSnap | null) => !!s && s.changedAt > 0 && Date.now() - s.changedAt < 8000;

/** Price change over the trades given: first vs last. */
export function change(trades: Trade[]) {
  if (trades.length < 2) return { abs: 0, pct: 0 };
  const a = trades[0].ticks;
  const b = trades[trades.length - 1].ticks;
  return { abs: b - a, pct: a ? ((b - a) / a) * 100 : 0 };
}
