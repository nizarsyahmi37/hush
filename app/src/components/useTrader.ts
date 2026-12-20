"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAnchorWallet, useConnection, useWallet } from "@solana/wallet-adapter-react";
import { DELEGATION_PROGRAM_ID } from "@magicblock-labs/ephemeral-rollups-sdk";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { AuctionClient, type OrderView, type Side, type TradingSession } from "@/lib/client";
import { PROGRAM_ID } from "@/lib/config";
import { hasStoredTeeToken, teeConnection, teeValidatorIdentity } from "@/lib/connections";
import { traderPda } from "@/lib/pdas";
import { createTradingSession } from "@/lib/session";
import { lotsFromShares, sharesPerLot, ticksFromUsd, usdPerShare } from "@/lib/units";
import { useMarketUnits } from "./useMarketUnits";

/**
 * Everything a trader does, in plain steps:
 *   fund   -> get test money (faucet)
 *   enter  -> one Solana transaction moves the money into a private rollup account
 *   trade  -> sealed orders, signed by a one-hour trading pass (session key): no popups
 * Finished orders are collected automatically and kept in a local history,
 * because collecting erases them from the rollup.
 */

export type Phase = "connect" | "loading" | "fund" | "enter" | "resume" | "trading";
export type Status = { text: string; tone: "work" | "ok" | "error" } | null;
export type Finished = {
  seq: string;
  side: Side;
  shares: number;
  limitUsd: number;
  filledShares: number;
  avgUsd: number;
  totalUsd: number;
  outcome: "filled" | "partly filled" | "cancelled" | "expired";
  at: number;
};

const sessionKey = (w: PublicKey, m: PublicKey) => `ma.session.${w.toBase58()}.${m.toBase58()}`;
const historyKey = (w: PublicKey, m: PublicKey) => `ma.history.${w.toBase58()}.${m.toBase58()}`;

function loadSession(w: PublicKey, m: PublicKey): TradingSession | null {
  try {
    const s = JSON.parse(localStorage.getItem(sessionKey(w, m)) ?? "null") as { sk: number[]; token: string; validUntil: number } | null;
    if (!s || s.validUntil < Date.now() / 1000 + 60) return null;
    return { keypair: Keypair.fromSecretKey(Uint8Array.from(s.sk)), token: new PublicKey(s.token), validUntil: s.validUntil };
  } catch {
    return null;
  }
}

function saveSession(w: PublicKey, m: PublicKey, s: TradingSession | null) {
  if (!s) return localStorage.removeItem(sessionKey(w, m));
  // The trading pass can place and cancel orders only. It cannot move money out.
  localStorage.setItem(sessionKey(w, m), JSON.stringify({ sk: Array.from(s.keypair.secretKey), token: s.token.toBase58(), validUntil: s.validUntil }));
}

async function tokenBalance(conn: Connection, mint: PublicKey, owner: PublicKey) {
  const b = await conn.getTokenAccountBalance(getAssociatedTokenAddressSync(mint, owner)).catch(() => null);
  return BigInt(b?.value.amount ?? "0");
}

const ERRORS: Record<number, string> = {
  6002: "Your trading account doesn't hold enough for this order. Lower the price or the number of shares.",
  6003: "The market is full for this session. Try again in a few seconds.",
  6004: "The market is between sessions. It reopens in about a minute.",
  6009: "Some orders are still open. Cancel them first.",
  6013: "You can have 8 orders at a time. Wait for one to finish, or cancel one.",
};

/** Turn any failure into one sentence that says what happened and what to do. */
export function explain(e: unknown): string {
  const msg = `${(e as Error)?.message ?? e} ${JSON.stringify((e as { logs?: string[] })?.logs ?? [])}`;
  if (/reject|declin|cancell?ed by user|denied/i.test(msg)) return "You declined in your wallet. Nothing was sent.";
  if (msg.includes("NO_FUNDS")) return "Your wallet has no test money yet. Grab the starter pack first.";
  if (msg.includes("ORDERS_PENDING")) return "An order is still finishing. Try again in a few seconds.";
  if (/signMessage|sign messages/i.test(msg)) return "This wallet can't sign messages. Try Phantom, Solflare or Backpack.";
  if (/no record of a prior credit|insufficient lamports|insufficient funds for (fee|rent)/i.test(msg))
    return "Your wallet needs a little devnet SOL for fees. Grab the starter pack, it includes some.";
  const code = /custom program error: 0x([0-9a-f]+)/i.exec(msg);
  if (code && ERRORS[parseInt(code[1], 16)]) return ERRORS[parseInt(code[1], 16)];
  if (/blockhash|expired|timed? ?out/i.test(msg)) return "The network was slow and the request expired. Try again.";
  const first = String((e as Error)?.message ?? e).split("\n")[0];
  return first.length > 160 ? `${first.slice(0, 160)}…` : first;
}

export function useTrader(market: PublicKey) {
  const units = useMarketUnits(market);
  const wallet = useAnchorWallet();
  const { signMessage } = useWallet();
  const { connection } = useConnection();
  const me = wallet?.publicKey ?? null;

  const [phase, setPhase] = useState<Phase>("connect");
  const [walletBal, setWalletBal] = useState<{ shares: number; usd: number; sol: number } | null>(null);
  const [account, setAccount] = useState<{ shares: number; usd: number; open: number } | null>(null);
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [history, setHistory] = useState<Finished[]>([]);
  const [status, setStatus] = useState<Status>(null);
  const [busy, setBusy] = useState(false);
  const [sessionUntil, setSessionUntil] = useState<number | null>(null);

  const clientRef = useRef<AuctionClient | null>(null);
  const lock = useRef<Promise<unknown>>(Promise.resolve());
  const ticking = useRef(false);
  const cancelled = useRef(new Set<string>());

  /** Run rollup work one piece at a time, so the background sync never races an action. */
  const serial = useCallback(<T,>(fn: () => Promise<T>): Promise<T> => {
    const p = lock.current.then(fn, fn);
    lock.current = p.catch(() => undefined);
    return p;
  }, []);

  const client = useCallback(async () => {
    if (!wallet) throw new Error("Connect a wallet first.");
    const c = clientRef.current;
    if (c && c.me.equals(wallet.publicKey)) return c;
    if (!signMessage) throw new Error("This wallet can't sign messages. Try Phantom, Solflare or Backpack.");
    const er = await teeConnection(wallet.publicKey, signMessage);
    const next = new AuctionClient(wallet, connection, er);
    next.session = loadSession(wallet.publicKey, market);
    clientRef.current = next;
    return next;
  }, [wallet, signMessage, connection, market]);

  // Reset when the wallet changes.
  useEffect(() => {
    clientRef.current = null;
    setAccount(null);
    setOrders([]);
    setStatus(null);
    setSessionUntil(null);
    if (me) {
      try {
        setHistory(JSON.parse(localStorage.getItem(historyKey(me, market)) ?? "[]"));
      } catch {
        setHistory([]);
      }
    } else setHistory([]);
  }, [me, market]);

  /** Work out where this wallet is in the flow from public Solana state. Never prompts. */
  const detect = useCallback(async () => {
    if (!me) return setPhase("connect");
    if (!units) return setPhase("loading");
    const [info, b, q, sol] = await Promise.all([
      connection.getAccountInfo(traderPda(market, me)).catch(() => null),
      tokenBalance(connection, units.baseMint, me),
      tokenBalance(connection, units.quoteMint, me),
      connection.getBalance(me).catch(() => 0),
    ]);
    setWalletBal({ shares: Number(b) / 1e6, usd: Number(q) / 1e6, sol: sol / LAMPORTS_PER_SOL });
    if (info?.owner.equals(DELEGATION_PROGRAM_ID)) {
      const s = loadSession(me, market);
      if (s && hasStoredTeeToken(me)) {
        setSessionUntil(s.validUntil);
        setPhase("trading");
      } else setPhase("resume");
    } else if (b > 0n || q > 0n || info?.owner.equals(PROGRAM_ID)) setPhase("enter");
    else setPhase("fund");
  }, [me, units, connection, market]);

  useEffect(() => {
    detect().catch(() => {});
  }, [detect]);

  const remember = useCallback(
    (o: OrderView) => {
      if (!me || !units) return;
      const spl = sharesPerLot(units);
      const filledShares = o.filledLots * spl;
      const totalUsd = Number(o.settledQuote) / 1e6;
      const item: Finished = {
        seq: o.seq,
        side: o.side,
        shares: o.qtyLots * spl,
        limitUsd: usdPerShare(o.priceTicks, units),
        filledShares,
        totalUsd,
        avgUsd: filledShares > 0 ? totalUsd / filledShares : 0,
        outcome:
          o.filledLots === o.qtyLots ? "filled" : o.filledLots > 0 ? "partly filled" : cancelled.current.has(o.seq) ? "cancelled" : "expired",
        at: Date.now(),
      };
      setHistory((h) => {
        if (h.some((x) => x.seq === item.seq)) return h;
        const next = [item, ...h].slice(0, 500);
        localStorage.setItem(historyKey(me, market), JSON.stringify(next));
        return next;
      });
    },
    [me, units, market],
  );

  /** Sync fills out of the sealed book, collect finished orders, refresh balances. */
  const refreshInner = useCallback(async () => {
    const c = await client();
    if (!c.session) return;
    await c.syncReceipts(market).catch(() => null); // fails harmlessly between sessions
    let list = await c.myOrders(market);
    const finished = list.filter((o) => !o.open);
    for (const o of finished) {
      try {
        await c.claim(market, o.slot);
        remember(o);
      } catch {
        // retried on the next pass
      }
    }
    if (finished.length) list = await c.myOrders(market);
    const t = await c.fetchTraderEr(market);
    if (t) setAccount({ shares: Number(t.freeBase.toString()) / 1e6, usd: Number(t.freeQuote.toString()) / 1e6, open: t.openOrders });
    setOrders(list.filter((o) => o.open));
  }, [client, market, remember]);

  // While trading: every two seconds, quietly sync and collect. The trading pass signs.
  useEffect(() => {
    if (phase !== "trading") return;
    const id = setInterval(() => {
      if (sessionUntil && sessionUntil < Date.now() / 1000 + 30) {
        if (me) saveSession(me, market, null);
        if (clientRef.current) clientRef.current.session = null;
        setSessionUntil(null);
        setPhase("resume");
        setStatus({ text: "Your trading pass expired. Approve once to keep trading.", tone: "ok" });
        return;
      }
      if (ticking.current) return;
      ticking.current = true;
      serial(refreshInner)
        .catch(() => {})
        .finally(() => (ticking.current = false));
    }, 2000);
    serial(refreshInner).catch(() => {});
    return () => clearInterval(id);
  }, [phase, sessionUntil, serial, refreshInner, me, market]);

  const run = useCallback(async (work: string, fn: () => Promise<string | void>) => {
    setBusy(true);
    setStatus({ text: work, tone: "work" });
    try {
      const done = await fn();
      setStatus(done ? { text: done, tone: "ok" } : null);
      return true;
    } catch (e) {
      setStatus({ text: explain(e), tone: "error" });
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const getFunds = () =>
    run("Sending your starter pack", async () => {
      if (!me) throw new Error("Connect a wallet first.");
      const res = await fetch("/api/faucet", { method: "POST", body: JSON.stringify({ wallet: me.toBase58(), market: market.toBase58() }) });
      const out = (await res.json()) as { error?: string };
      if (res.status === 429) throw new Error(`You just got test money. ${out.error?.replace(/^try/, "Try") ?? ""}.`);
      if (!res.ok) throw new Error(out.error ?? res.statusText);
      await detect();
      return "Starter pack arrived: 10 shares and $2,500 in test dollars.";
    });

  const enter = () =>
    run("Approve in your wallet to enter the market", async () => {
      if (!me || !units) throw new Error("Connect a wallet first.");
      const c = await client();
      const info = await connection.getAccountInfo(traderPda(market, me));
      if (info?.owner.equals(DELEGATION_PROGRAM_ID)) {
        setStatus({ text: "Approve in your wallet for another hour of trading", tone: "work" });
        c.session = await createTradingSession(c.wallet, c.baseConnection);
      } else {
        const [b, q] = await Promise.all([tokenBalance(connection, units.baseMint, me), tokenBalance(connection, units.quoteMint, me)]);
        if (!info && b === 0n && q === 0n) throw new Error("NO_FUNDS");
        setStatus({ text: "Approve in your wallet to move your test money into your game account", tone: "work" });
        await c.join(market, units.baseMint, units.quoteMint, b, q, await teeValidatorIdentity());
        setStatus({ text: "Setting up your game account, a few seconds", tone: "work" });
        await c.waitTraderOnEr(market);
      }
      const t = await c.fetchTraderEr(market);
      if (t && !t.private) {
        setStatus({ text: "One last approval makes your game account private", tone: "work" });
        await c.initTraderPermission(market);
      }
      saveSession(me, market, c.session);
      setSessionUntil(c.session!.validUntil);
      setPhase("trading");
      return "You're in! Place an order to earn your first badge.";
    });

  const place = (side: Side, shares: number, priceUsd: number, ttlBatches: number) =>
    run("Placing your order", () =>
      serial(async () => {
        if (!units) throw new Error("Market not loaded yet.");
        const c = await client();
        await c.placeOrder(market, side, ticksFromUsd(priceUsd, units), lotsFromShares(shares, units), ttlBatches);
        await refreshInner();
        return "Order placed! It stays hidden until the next match, about a second.";
      }),
    );

  const cancel = (o: OrderView) =>
    run("Cancelling", () =>
      serial(async () => {
        const c = await client();
        cancelled.current.add(o.seq);
        await c.cancelOrder(market, o.slot);
        await refreshInner();
        return "Cancelled. What it held is back in your trading account.";
      }),
    );

  const cashOut = () =>
    run("Closing your open orders", () =>
      serial(async () => {
        if (!me || !units) throw new Error("Connect a wallet first.");
        const c = await client();
        for (const o of orders) {
          cancelled.current.add(o.seq);
          await c.cancelOrder(market, o.slot).catch(() => null);
        }
        await refreshInner();
        const t = await c.fetchTraderEr(market);
        if (t && t.openOrders > 0) throw new Error("ORDERS_PENDING");
        setStatus({ text: "Approve to move your account back to Solana", tone: "work" });
        await c.closeTraderSession(market);
        setStatus({ text: "Waiting for Solana to confirm", tone: "work" });
        for (let i = 0; i < 60; i++) {
          const info = await connection.getAccountInfo(traderPda(market, me));
          if (info?.owner.equals(PROGRAM_ID)) break;
          await new Promise((r) => setTimeout(r, 1000));
        }
        setStatus({ text: "Approve to send everything to your wallet", tone: "work" });
        const tb = await c.base.account.trader.fetch(traderPda(market, me));
        await c.withdraw(market, units.baseMint, units.quoteMint, BigInt(tb.freeBase.toString()), BigInt(tb.freeQuote.toString()));
        saveSession(me, market, null);
        c.session = null;
        setSessionUntil(null);
        setAccount(null);
        setOrders([]);
        await detect();
        return "Everything is back in your wallet.";
      }),
    );

  return { units, me, phase, walletBal, account, orders, history, status, busy, sessionUntil, getFunds, enter, place, cancel, cashOut, setStatus };
}
