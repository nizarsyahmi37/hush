"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PublicKey } from "@solana/web3.js";
import type { OrderView, Side } from "@/lib/client";
import type { PracticeMarket } from "@/lib/markets";
import { BADGES, gameState, xpFor } from "@/lib/game";
import { fmtUsd, sharesPerLot, usdPerShare, type Units } from "@/lib/units";
import { Breath } from "./ascii/Breath";
import { Sealed } from "./ascii/Sealed";
import { Badges } from "./game/Badges";
import { Burst } from "./game/Burst";
import { Hud } from "./game/Hud";
import { Toasts, type Cheer } from "./game/Toasts";
import { WalletButton } from "./WalletButton";
import { useTrader, type Finished, type Phase, type Status } from "./useTrader";

const n = (x: number, d = 2) => x.toLocaleString("en-US", { maximumFractionDigits: d });

export function TradeFlow({
  market,
  lastTicks,
  practice,
  chart,
}: {
  market: PublicKey;
  lastTicks: number;
  practice: PracticeMarket | null;
  /** The market's chart and trades, shown in the wide column. */
  chart: React.ReactNode;
}) {
  const t = useTrader(market);
  const demo = !!practice;
  const sym = practice?.symbol ?? "test";
  const game = useMemo(() => gameState(t.history, t.orders.length), [t.history, t.orders.length]);
  const { queue, done } = useCheers(t.history, game, t.me?.toBase58() ?? null);
  const portfolio = usePortfolio(t.me?.toBase58() ?? null, market.toBase58(), t.phase, t.account, t.orders, t.units, lastTicks);
  const trading = t.phase === "trading" && !!t.units;

  let side: React.ReactNode;
  if (t.phase === "connect")
    side = (
      <div className="panel p-6 text-center">
        <p className="wide text-lg font-extrabold">Start trading {sym}</p>
        <p className="mx-auto mt-2 max-w-[40ch]">Connect a Solana wallet to get your free practice account. It works like logging in. Everything uses test money on Solana devnet, a test network.</p>
        <div className="mt-6">
          <WalletButton className="key-big" label="connect wallet" />
        </div>
        <p className="hint mx-auto mt-6 max-w-[42ch]">No wallet yet? Install Phantom from phantom.com. Then open Settings, Developer settings, turn on Testnet mode and pick Solana Devnet.</p>
      </div>
    );
  else if (t.phase === "loading" || !t.units) side = <p className="hint text-center">Loading your account <Breath /></p>;
  else if (!trading)
    side = <Quests phase={t.phase} demo={demo} sym={sym} busy={t.busy} walletBal={t.walletBal} onFunds={t.getFunds} onEnter={t.enter} />;
  else
    side = (
      <>
        <Hud game={game} account={t.account} until={t.sessionUntil} portfolio={portfolio} sym={sym} />
        <div>
          <h2 className="wide text-lg font-extrabold">Place an order</h2>
          <p className="hint mt-1">Orders stay hidden until the next match, about once a second.</p>
          <div className="mt-4">
            <OrderForm units={t.units!} lastTicks={lastTicks} account={t.account} busy={t.busy} onPlace={t.place} first={game.xp === 0} sym={sym} />
          </div>
        </div>
      </>
    );

  return (
    <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-start">
      <div className="min-w-0 space-y-14">
        {chart}
        {trading && (
          <>
            <Section title="Your orders" note="Waiting orders on top. Finished ones below, newest first.">
              <Orders orders={t.orders} history={t.history} units={t.units!} busy={t.busy} onCancel={t.cancel} />
            </Section>
            <Section title="Badges" note={`${game.earned.size} of ${BADGES.length} earned. Each one is worth 25 XP.`}>
              <Badges earned={game.earned} />
            </Section>
            <Section title="Done for now?">
              <p className="hint max-w-[56ch]">Cancels any waiting orders and moves your shares and dollars from your practice account back to your wallet. Your wallet asks twice. Your rank and badges stay in this browser.</p>
              <div className="mt-5">
                <button className="key key-quiet" disabled={t.busy} onClick={t.cashOut}>cash out to my wallet</button>
              </div>
            </Section>
          </>
        )}
      </div>
      <aside className="space-y-8 lg:sticky lg:top-6">
        {side}
        <StatusLine status={t.status} />
      </aside>
      <Toasts queue={queue} onDone={done} />
    </div>
  );
}

export type Portfolio = { value: number; pnl: number | null; pct: number | null };

/**
 * Account value at the last price, and profit or loss since this browser first
 * saw the account (both measured at today's price, so it shows trading skill,
 * not the price moving under shares you were given).
 */
function usePortfolio(
  who: string | null,
  market: string,
  phase: Phase,
  account: { shares: number; usd: number } | null,
  orders: OrderView[],
  units: Units | null,
  lastTicks: number,
): Portfolio | null {
  const k = who ? `ma.base.${who}.${market}` : null;
  useEffect(() => {
    if (k && (phase === "fund" || phase === "enter")) localStorage.removeItem(k);
  }, [k, phase]);
  if (!k || !account || !units || lastTicks <= 0) return null;
  const spl = sharesPerLot(units);
  let shares = account.shares;
  let usd = account.usd;
  for (const o of orders) {
    const left = (o.qtyLots - o.filledLots) * spl;
    if (o.side === "bid") usd += left * usdPerShare(o.priceTicks, units);
    else shares += left;
  }
  const px = usdPerShare(lastTicks, units);
  const value = usd + shares * px;
  let base: { shares: number; usd: number } | null = null;
  try {
    base = JSON.parse(localStorage.getItem(k) ?? "null");
  } catch {}
  if (!base) {
    base = { shares, usd };
    localStorage.setItem(k, JSON.stringify(base));
  }
  const start = base.usd + base.shares * px;
  const pnl = value - start;
  return { value, pnl, pct: start ? (pnl / start) * 100 : null };
}

/** Celebrate new fills, new badges and level-ups, but never what was already there on load. */
function useCheers(history: Finished[], game: ReturnType<typeof gameState>, who: string | null) {
  const [queue, setQueue] = useState<Cheer[]>([]);
  const seen = useRef<{ who: string | null; seqs: Set<string>; badges: Set<string>; level: number } | null>(null);
  const id = useRef(0);

  useEffect(() => {
    const s = seen.current;
    if (!s || s.who !== who) {
      seen.current = { who, seqs: new Set(history.map((h) => h.seq)), badges: new Set(game.earned), level: game.level };
      return;
    }
    const add: Cheer[] = [];
    for (const h of history) {
      if (s.seqs.has(h.seq)) continue;
      s.seqs.add(h.seq);
      if (h.filledShares > 0)
        add.push({
          id: ++id.current,
          tone: "fill",
          title: `${h.side === "bid" ? "Bought" : "Sold"} ${n(h.filledShares, 4)} at ${fmtUsd(h.avgUsd)}! +${xpFor(h)} XP`,
          body: h.outcome === "partly filled" ? `${n(h.filledShares, 4)} of ${n(h.shares, 4)} shares were matched.` : "Your order was matched.",
        });
    }
    for (const b of BADGES)
      if (game.earned.has(b.id) && !s.badges.has(b.id)) {
        s.badges.add(b.id);
        add.push({ id: ++id.current, tone: "badge", title: `Badge unlocked: ${b.name}`, body: `${b.how}. +25 XP` });
      }
    if (game.level > s.level) add.push({ id: ++id.current, tone: "level", title: `Promoted to ${game.levelName}!`, body: `Rank ${game.level + 1} of 8. Keep trading to climb.` });
    s.level = game.level;
    if (add.length) setQueue((q) => [...q, ...add]);
  }, [history, game, who]);

  const done = useCallback((x: number) => setQueue((q) => q.filter((c) => c.id !== x)), []);
  return { queue, done };
}

function Section({ title, note, children }: { title?: string; note?: string; children: React.ReactNode }) {
  return (
    <section>
      {title && <h2 className="wide text-lg font-extrabold">{title}</h2>}
      {note && <p className="hint mt-1">{note}</p>}
      <div className={title ? "mt-6" : ""}>{children}</div>
    </section>
  );
}

/* ───────────── getting started: a real sequence, drawn as a level map ───────────── */

function Quests({
  phase,
  demo,
  sym,
  busy,
  walletBal,
  onFunds,
  onEnter,
}: {
  phase: Phase;
  demo: boolean;
  sym: string;
  busy: boolean;
  walletBal: { shares: number; usd: number; sol: number } | null;
  onFunds: () => void;
  onEnter: () => void;
}) {
  const current = phase === "fund" ? 0 : 1;
  const quests = [
    {
      title: "Grab your starter pack",
      reward: `10 ${sym} shares + $2,500`,
      body: `Free test ${sym} shares and test dollars, plus a tiny bit of test SOL to pay network fees. None of it is real money.`,
      action: demo ? <button className="key key-big" disabled={busy} onClick={onFunds}>{busy ? <>sending <Breath /></> : "get starter pack"}</button> : null,
    },
    {
      title: phase === "resume" ? "Pick up where you left off" : "Enter the market",
      reward: "1 hour of trading",
      body:
        phase === "resume"
          ? "Your money is already inside. Approve once for a new one-hour trading pass."
          : "Moves your test money from your wallet into your game account for this stock. Only you can see it. Your wallet asks you to approve up to three times. After that you can trade for an hour without approving each order.",
      action: (
        <button className="key key-big" disabled={busy} onClick={onEnter}>
          {busy ? <>working <Breath /></> : phase === "resume" ? "continue playing" : "enter the market"}
        </button>
      ),
    },
    { title: "Place your first order", reward: "First order badge", body: "", action: null },
  ];
  const q = quests[current];

  return (
    <Section>
      <ol aria-label="Getting started" className="flex items-center justify-center">
        {quests.map((s, i) => {
          const state = i < current ? "done" : i === current ? "now" : "later";
          return (
            <li key={s.title} className="flex items-center" aria-current={state === "now" ? "step" : undefined}>
              {i > 0 && <span aria-hidden className={`px-1 font-bold sm:px-2 ${i <= current ? "text-leaf" : "text-reed"}`}>{"-----"}</span>}
              <span
                className={`wide flex h-11 w-11 items-center justify-center rounded-full border-2 font-extrabold ${
                  state === "done" ? "border-khaki bg-fern" : state === "now" ? "bob border-khaki bg-sun shadow-[0_3px_0_var(--color-khaki)]" : "border-dashed border-reed text-moss"
                }`}
              >
                <span className="sr-only">{`Step ${i + 1}, ${state === "done" ? "done" : state === "now" ? "current" : "next"}: ${s.title}`}</span>
                <span aria-hidden>{state === "done" ? "ok" : i + 1}</span>
              </span>
            </li>
          );
        })}
      </ol>

      <div key={current} className="settle panel mt-8 p-6 text-center">
        <p className="hint">Step {current + 1} of 3</p>
        <h2 className="wide mt-1 text-xl font-extrabold">{q.title}</h2>
        <p className="mt-2 inline-block rounded-full border-2 border-khaki bg-sprout px-3 text-sm font-bold">reward: {q.reward}</p>
        <p className="mx-auto mt-4 max-w-[50ch]">{q.body}</p>
        {current === 1 && walletBal && (
          <p className="hint mt-2">In your wallet now: {n(walletBal.shares, 4)} {sym} shares and {fmtUsd(walletBal.usd)}.</p>
        )}
        {q.action && <div className="mt-7">{q.action}</div>}
        {current === 0 && demo && (
          <p className="hint mt-6">
            Already got a starter pack for this stock? <button className="link" onClick={onEnter}>Skip this step</button>
          </p>
        )}
      </div>
    </Section>
  );
}

/* ───────────── the order ticket ───────────── */

const LIFETIMES = [
  { label: "10 sec", batches: 10 },
  { label: "1 min", batches: 60 },
  { label: "5 min", batches: 300 },
];

const BUY_ART = "  ^\n /|\\\n  |";
const SELL_ART = "  |\n \\|/\n  v";

function OrderForm({
  units,
  lastTicks,
  account,
  busy,
  onPlace,
  first,
  sym,
}: {
  sym: string;
  units: Units;
  lastTicks: number;
  account: { shares: number; usd: number } | null;
  busy: boolean;
  onPlace: (side: Side, shares: number, priceUsd: number, ttl: number) => Promise<boolean>;
  first: boolean;
}) {
  const [side, setSide] = useState<Side>("bid");
  const [shares, setShares] = useState(1);
  const [price, setPrice] = useState("");
  const [edited, setEdited] = useState(false);
  const [ttl, setTtl] = useState(60);
  const [sealedAt, setSealedAt] = useState(0);
  const [shake, setShake] = useState(0);
  const last = lastTicks > 0 ? usdPerShare(lastTicks, units) : 0;
  const step = sharesPerLot(units);

  // Suggest a price that usually fills: a little above the last trade to buy, a little below to sell.
  useEffect(() => {
    if (edited || !last) return;
    setPrice((side === "bid" ? last * 1.005 : last * 0.995).toFixed(2));
  }, [side, last, edited]);

  const p = Number(price);
  const total = p * shares;
  const valid = p > 0 && shares > 0;
  const short =
    account && valid && (side === "bid" ? total > account.usd + 1e-9 : shares > account.shares + 1e-9)
      ? side === "bid"
        ? `That needs ${fmtUsd(total)}, and you have ${fmtUsd(account.usd)} in cash.`
        : `You have ${n(account.shares, 4)} shares to sell.`
      : null;
  const buy = side === "bid";
  const maxShares = account ? (buy ? (p > 0 ? Math.floor(account.usd / p / step) * step : 0) : Math.floor(account.shares / step) * step) : 0;

  return (
    <form
      className="panel p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid || short) return setShake((k) => k + 1);
        if (await onPlace(side, shares, p, ttl)) setSealedAt((k) => k + 1);
        else setShake((k) => k + 1);
      }}
    >
      <div className="grid grid-cols-2 gap-4" role="group" aria-label="Buy or sell">
        <button type="button" className="tile tile-buy" aria-pressed={buy} onClick={() => setSide("bid")}>
          <span aria-hidden className="tile-art">{BUY_ART}</span>
          <span className="wide mt-2 text-lg font-extrabold">buy</span>
        </button>
        <button type="button" className="tile tile-sell" aria-pressed={!buy} onClick={() => setSide("ask")}>
          <span aria-hidden className="tile-art">{SELL_ART}</span>
          <span className="wide mt-2 text-lg font-extrabold">sell</span>
        </button>
      </div>

      <div className="mt-7 grid gap-6">
        <div>
          <label htmlFor="shares" className="hint block">how many shares</label>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" className="key key-quiet key-small w-10" aria-label="one fewer share" onClick={() => setShares((s) => Math.max(step, s - step))}>-</button>
            <input
              id="shares"
              inputMode="numeric"
              className="field w-[7ch] text-center text-lg tabular-nums"
              value={shares}
              onChange={(e) => setShares(Math.max(0, Math.round(Number(e.target.value.replace(/[^0-9.]/g, "")) / step) * step))}
            />
            <button type="button" className="key key-quiet key-small w-10" aria-label="one more share" onClick={() => setShares((s) => s + step)}>+</button>
            {maxShares > 0 && (
              <button type="button" className="pill ml-1" onClick={() => setShares(maxShares)}>max {n(maxShares, 4)}</button>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="price" className="hint block">{buy ? "your price: the most you'll pay per share" : "your price: the least you'll take per share"}</label>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-lg font-bold text-moss">$</span>
            <input
              id="price"
              inputMode="decimal"
              className="field w-[11ch] text-lg tabular-nums"
              value={price}
              placeholder={last ? last.toFixed(2) : "0.00"}
              onChange={(e) => {
                setEdited(true);
                setPrice(e.target.value.replace(/[^0-9.]/g, ""));
              }}
            />
          </div>
          {last > 0 && (
            <p className="hint mt-2">
              Price now {fmtUsd(last)}.{" "}
              {edited && (
                <button type="button" className="link" onClick={() => setEdited(false)}>use a price that usually fills</button>
              )}
            </p>
          )}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <span className="hint mr-1">if not matched, give up after</span>
        {LIFETIMES.map((l) => (
          <button key={l.batches} type="button" className="pill" aria-pressed={ttl === l.batches} onClick={() => setTtl(l.batches)}>
            {l.label}
          </button>
        ))}
      </div>

      <div className="mt-7 rounded-[14px] border-2 border-dashed border-reed bg-ivory p-4" aria-live="polite">
        {valid ? (
          buy ? (
            <p>Buy <b className="text-leaf">{n(shares, 4)} {sym}</b> at <b>{fmtUsd(p)}</b> or less. Up to {fmtUsd(total)} is set aside until it fills.</p>
          ) : (
            <p>Sell <b className="text-rust">{n(shares, 4)} {sym}</b> at <b>{fmtUsd(p)}</b> or more, about {fmtUsd(total)}.</p>
          )
        ) : (
          <p className="hint">Choose how many shares and a price.</p>
        )}
        <p className="hint mt-1">You never get a worse price than yours. If the match price is better, you keep the difference and earn bonus XP.</p>
        {short && <p key={shake} className="wiggle mt-2 font-bold text-rust">{short}</p>}
      </div>

      <div className="relative mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
        <button key={shake} type="submit" className={`key key-big ${buy ? "" : "key-sell"} ${shake ? "wiggle" : ""}`} disabled={busy || !valid || !!short}>
          {busy ? <>placing <Breath /></> : `place ${buy ? "buy" : "sell"} order`}
        </button>
        {sealedAt > 0 && (
          <span key={sealedAt} className="relative">
            <Burst count={14} spread={90} />
            <span className="float-up inline-block font-bold text-leaf">+5 XP</span>
          </span>
        )}
        {first && !busy && <span className="hint">Your first order earns a badge.</span>}
      </div>
    </form>
  );
}

/* ───────────── orders: sealed while open, plain sentences when done ───────────── */

function Orders({
  orders,
  history,
  units,
  busy,
  onCancel,
}: {
  orders: OrderView[];
  history: Finished[];
  units: Units;
  busy: boolean;
  onCancel: (o: OrderView) => void;
}) {
  if (!orders.length && !history.length)
    return (
      <div className="rounded-[14px] border-2 border-dashed border-reed p-6 text-center">
        <p aria-hidden className="text-moss">{"( -_- )"}</p>
        <p className="hint mt-2">No orders yet. Place one above and it shows up here.</p>
      </div>
    );
  const spl = sharesPerLot(units);
  return (
    <ul className="space-y-3">
      {orders.map((o) => (
        <li key={o.seq} className="settle flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-[14px] border-2 border-khaki bg-cream px-4 py-3">
          <span>
            <span className={`font-bold ${o.side === "bid" ? "text-leaf" : "text-rust"}`}>{o.side === "bid" ? "buy" : "sell"}</span>{" "}
            {n(o.qtyLots * spl, 4)} at {fmtUsd(usdPerShare(o.priceTicks, units))}
            <span className="hint block">
              <Sealed /> hidden, waiting for the next match
            </span>
          </span>
          <button className="key key-quiet key-small" disabled={busy} onClick={() => onCancel(o)}>cancel</button>
        </li>
      ))}
      {history.slice(0, 8).map((h) => {
        const hit = h.filledShares > 0;
        const gained = xpFor(h);
        return (
          <li key={h.seq} className={`settle flex items-start justify-between gap-4 rounded-[14px] border-2 px-4 py-3 ${hit ? "border-reed bg-sprout/50" : "border-dashed border-reed"}`}>
            <span>
              {hit ? (
                <>
                  <span className="font-bold">{h.side === "bid" ? "Bought" : "Sold"}</span> {n(h.filledShares, 4)} at {fmtUsd(h.avgUsd)}
                  <span className="hint block">
                    {h.outcome === "partly filled" ? `${n(h.filledShares, 4)} of ${n(h.shares, 4)} filled, ` : ""}
                    {h.side === "bid" ? `paid ${fmtUsd(h.totalUsd)}` : `received ${fmtUsd(h.totalUsd)}`}
                    {improvement(h)}
                  </span>
                </>
              ) : (
                <>
                  <span className="font-bold text-moss">{h.outcome === "cancelled" ? "Cancelled" : "Not matched in time"}</span>
                  <span className="hint block">
                    {h.side === "bid" ? "Buy" : "Sell"} {n(h.shares, 4)} at {fmtUsd(h.limitUsd)}. Nothing was traded. {h.outcome === "cancelled" ? "" : "Tip: a price closer to the price now matches more often."}
                  </span>
                </>
              )}
            </span>
            {gained > 0 && <span className="shrink-0 rounded-full border-2 border-khaki bg-sun px-2 text-sm font-bold">+{gained} XP</span>}
          </li>
        );
      })}
    </ul>
  );
}

function improvement(h: Finished) {
  const saved = (h.side === "bid" ? h.limitUsd - h.avgUsd : h.avgUsd - h.limitUsd) * h.filledShares;
  return saved >= 0.005 ? `, ${fmtUsd(saved)} better than your price` : "";
}

/* ───────────── one status line ───────────── */

function StatusLine({ status }: { status: Status }) {
  const [shown, setShown] = useState<Status>(status);
  useEffect(() => {
    setShown(status);
    if (status?.tone === "ok") {
      const id = setTimeout(() => setShown(null), 9000);
      return () => clearTimeout(id);
    }
  }, [status]);
  return (
    <div className="mt-8 min-h-[1.75em]" role="status" aria-live="polite">
      {shown && (
        <p
          key={shown.text}
          className={`${shown.tone === "error" ? "wiggle text-rust" : "settle"} ${shown.tone === "ok" ? "caret text-leaf" : shown.tone === "work" ? "text-moss" : ""} font-bold`}
        >
          <span aria-hidden className="mr-3">{shown.tone === "error" ? "!" : shown.tone === "ok" ? ">" : "~"}</span>
          {shown.text}
          {shown.tone === "work" && <Breath className="ml-2" />}
        </p>
      )}
    </div>
  );
}
