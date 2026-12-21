"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Enso } from "@/components/ascii/Enso";
import { Badges } from "@/components/game/Badges";
import { MarketCard } from "@/components/MarketCard";
import { BADGES, LEVELS } from "@/lib/game";
import { MARKETS } from "@/lib/markets";

const STEPS = [
  {
    title: "Get pretend money",
    body: "Connect a Solana wallet and grab a free starter pack: 10 test shares and $2,500 in test dollars.",
  },
  {
    title: "Say what you want",
    body: "For example: buy 2 Ford shares and pay at most $12.60 each. Or sell 1 Tesla share for at least $390.",
  },
  {
    title: "Get matched every second",
    body: "Once a second, everyone's orders are matched at one price. If that price is better than yours, you keep the difference.",
  },
];

const WORDS = [
  ["Share", "A small piece of a company. Here each share is a test token whose price follows the real stock."],
  ["Buy / sell", "Buy to get shares with your dollars. Sell to turn shares back into dollars."],
  ["Your price", "The most you'll pay when buying, or the least you'll take when selling. You never get a worse price than this."],
  ["Matched", "Your order found someone on the other side, and the trade happened."],
  ["Hidden order", "Nobody can see your order before it's matched, not other players and not the bot."],
  ["XP", "Points. You earn them for placing orders, getting matched and collecting badges."],
];

export default function Home() {
  const router = useRouter();
  const [manual, setManual] = useState("");
  const [showAddr, setShowAddr] = useState(false);
  const first = MARKETS[0];

  useEffect(() => {
    if (location.hash === "#how") document.getElementById("how")?.scrollIntoView();
  }, []);

  return (
    <div className="mx-auto max-w-[46rem]">
      <section className="text-center">
        <p className="inline-block rounded-full border-2 border-khaki bg-sun px-3 text-sm font-bold">paper trading, free</p>
        <h1 className="wide mx-auto mt-5 max-w-[18ch] text-[clamp(1.8rem,5.4vw,2.8rem)] leading-[1.12] font-extrabold tracking-tight">
          Learn to trade stocks with pretend money.
        </h1>
        <p className="mx-auto mt-5 max-w-[50ch]">
          Get $2,500 in test dollars and trade Tesla, NVIDIA, Apple and Ford at their real prices, with test tokens. Earn points as you learn. Nothing here costs or pays real money.
        </p>
        {first && (
          <div className="mt-9 flex flex-col items-center gap-4">
            <Link href={`/market/${first.market.toBase58()}`} className="key key-big">start playing</Link>
            <a href="#how" className="link hint">or see how it works first</a>
          </div>
        )}
      </section>

      <section className="mt-24">
        <h2 className="wide text-xl font-extrabold">Pick a stock</h2>
        <p className="hint mt-1">Prices follow the real stock market, then move as players and the bots trade. Test tokens only, not real shares.</p>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {MARKETS.map((m) => (
            <li key={m.symbol}>
              <MarketCard m={m} />
            </li>
          ))}
        </ul>
      </section>

      <section id="how" className="mt-28 scroll-mt-16">
        <h2 className="wide text-xl font-extrabold">How it works</h2>
        <ol className="mt-8 space-y-7">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-4">
              <span aria-hidden className="wide flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-khaki bg-fern font-extrabold">{i + 1}</span>
              <span>
                <span className="block font-bold">{s.title}</span>
                <span className="block max-w-[56ch]">{s.body}</span>
              </span>
            </li>
          ))}
        </ol>

        <div className="panel mt-12 grid items-center gap-6 p-6 sm:grid-cols-[auto_1fr] sm:p-8">
          {first && (
            <div className="flex justify-center">
              <Enso market={first.market} compact />
            </div>
          )}
          <div>
            <p className="font-bold">Why the circle?</p>
            <p className="mt-2">
              It&apos;s a one-second timer. While it fills, orders wait, hidden. When it closes, they are all matched at once, at one price.
            </p>
            <p className="hint mt-3">
              In many real markets, fast traders can see your order coming and jump ahead of you. Here nobody can see it, so that can&apos;t happen. That&apos;s the idea this game lets you try.
            </p>
          </div>
        </div>
      </section>

      <section className="mt-28">
        <h2 className="wide text-xl font-extrabold">Words you&apos;ll see</h2>
        <dl className="mt-6 divide-y-2 divide-dashed divide-reed">
          {WORDS.map(([w, d]) => (
            <div key={w} className="grid gap-1 py-3 sm:grid-cols-[12ch_1fr] sm:gap-6">
              <dt className="font-bold">{w}</dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-28">
        <h2 className="wide text-xl font-extrabold">Get promoted as you trade</h2>
        <p className="hint mt-1">Every order, every match and every badge earns XP. Rise from intern to market legend.</p>
        <ol className="mt-8 flex flex-wrap items-end gap-2">
          {LEVELS.map((l, i) => (
            <li key={l.name} className="group flex flex-col items-center gap-2">
              <span
                aria-hidden
                className="wide flex w-[4.6rem] items-end justify-center rounded-[12px] border-2 border-khaki bg-sprout pb-1 text-lg font-extrabold transition-transform duration-200 group-hover:-translate-y-1"
                style={{ height: `${2.2 + i * 0.55}rem` }}
              >
                {l.art}
              </span>
              <span className="max-w-[4.6rem] text-center text-[0.7rem] leading-tight font-bold">{l.name}</span>
            </li>
          ))}
        </ol>
        <p className="hint mt-10">{BADGES.length} badges to collect, 25 XP each:</p>
        <div className="mt-4">
          <Badges earned={new Set()} />
        </div>
      </section>

      <section className="mt-24">
        <p className="hint max-w-[60ch]">
          Under the hood: orders are kept hidden inside a MagicBlock private rollup, which runs in secure hardware on Solana devnet. Real prices come from public market data. Your test money stays in your own Solana token accounts.{" "}
          <button className="link" onClick={() => setShowAddr((s) => !s)}>Open a market by address</button>
        </p>
        {showAddr && (
          <form
            className="settle mt-4 flex flex-wrap items-center gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (manual.trim()) router.push(`/market/${manual.trim()}`);
            }}
          >
            <label htmlFor="addr" className="sr-only">market address</label>
            <input id="addr" className="field min-w-0 flex-1" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="paste a market address" />
            <button className="key key-quiet key-small" disabled={!manual.trim()}>open</button>
          </form>
        )}
      </section>
    </div>
  );
}
