"use client";

import { useEffect, useRef, useState } from "react";
import { fmtUsd } from "@/lib/units";
import { meter, type GameState } from "@/lib/game";
import { Breath } from "../ascii/Breath";

const n = (x: number, d = 2) => x.toLocaleString("en-US", { maximumFractionDigits: d });

/** The scoreboard: who you are in the game, and what's in your private account. */
export function Hud({
  game,
  account,
  until,
  portfolio,
  sym,
}: {
  portfolio: { value: number; pnl: number | null; pct: number | null } | null;
  sym: string;
  game: GameState;
  account: { shares: number; usd: number } | null;
  until: number | null;
}) {
  const frac = game.levelSpan ? game.intoLevel / game.levelSpan : 1;
  const bar = meter(frac, 22);
  const filled = bar.replace(/-+$/, "");
  const prevXp = useRef(game.xp);
  const [gain, setGain] = useState<{ k: number; xp: number } | null>(null);
  useEffect(() => {
    const d = game.xp - prevXp.current;
    prevXp.current = game.xp;
    if (d > 0) setGain((g) => ({ k: (g?.k ?? 0) + 1, xp: d }));
  }, [game.xp]);

  const up = (portfolio?.pnl ?? 0) >= 0;
  return (
    <div className="panel p-5">
      <p className="hint">Practice account value</p>
      <p className="wide text-2xl font-extrabold tabular-nums">{portfolio ? fmtUsd(portfolio.value) : <Breath />}</p>
      {portfolio && portfolio.pnl !== null && (
        <p className={`text-sm font-bold tabular-nums ${Math.abs(portfolio.pnl) < 0.005 ? "text-moss" : up ? "text-leaf" : "text-rust"}`}>
          {up ? "▲ +" : "▼ "}
          {fmtUsd(portfolio.pnl)} {portfolio.pct !== null && `(${up ? "+" : ""}${portfolio.pct.toFixed(2)}%)`} <span className="font-normal text-moss">profit from your trades</span>
        </p>
      )}
      <dl className="mt-4 grid grid-cols-2 gap-3">
        <Stat label={`${sym} shares`} value={account ? n(account.shares, 4) : null} />
        <Stat label="cash" value={account ? fmtUsd(account.usd) : null} />
      </dl>
      <div className="mt-5 border-t-2 border-dashed border-reed pt-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="flex items-center gap-4">
          <span
            key={game.level}
            aria-hidden
            className="pop wide flex h-11 w-11 items-center justify-center rounded-[12px] border-2 border-khaki bg-sprout text-lg font-extrabold"
          >
            {game.levelArt}
          </span>
          <div>
            <p className="hint">Rank {game.level + 1} of 8</p>
            <p className="wide text-base leading-tight font-extrabold">{game.levelName}</p>
          </div>
        </div>
        <div className="relative text-right">
          <p className="hint">XP (points)</p>
          <p className="wide text-base leading-tight font-extrabold tabular-nums">{game.xp}</p>
          {gain && (
            <span key={gain.k} aria-hidden className="float-up absolute -top-2 right-0 rounded-full border-2 border-khaki bg-sun px-2 text-sm font-bold">
              +{gain.xp}
            </span>
          )}
        </div>
      </div>

      <div className="mt-4" aria-label={`${game.intoLevel} of ${game.levelSpan} XP to the next level`}>
        <p aria-hidden className="overflow-hidden text-[clamp(11px,3vw,14px)] font-bold whitespace-nowrap">
          <span className="text-moss">[</span>
          <span className="text-leaf">{filled.slice(0, -1)}</span>
          {filled && <span className="glint text-leaf">{filled.slice(-1)}</span>}
          <span className="text-reed">{bar.slice(filled.length)}</span>
          <span className="text-moss">]</span>
        </p>
        <p className="hint mt-1">
          {game.nextName ? `${game.levelSpan - game.intoLevel} XP until promotion to ${game.nextName}` : "Top rank. Nothing left to prove."}
        </p>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3">
        <Stat label="matches in a row" value={game.streak ? `${game.streak}x` : "0"} hot={game.streak >= 2} />
        <Stat label="saved vs. your price" value={fmtUsd(game.saved)} />
      </dl>
      </div>
      <p className="hint mt-4">
        Only you can see this account.
        {until && ` No wallet approvals needed until ${new Date(until * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`}
      </p>
    </div>
  );
}

function Stat({ label, value, hot }: { label: string; value: string | null; hot?: boolean }) {
  return (
    <div>
      <dt className="hint">{label}</dt>
      <dd key={value ?? ""} className={`settle text-lg font-bold tabular-nums ${hot ? "text-leaf" : ""}`}>
        {value ?? <Breath />}
        {hot && <span aria-hidden className="bob ml-1 inline-block">{"~"}</span>}
      </dd>
    </div>
  );
}
