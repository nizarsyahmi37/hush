"use client";

import { useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { teeValidatorIdentity } from "@/lib/connections";
import { useAuctionClient } from "@/components/useAuctionClient";
import { useAction } from "@/components/useAction";
import { Log } from "@/components/Log";

/** Market operator console: create a market and run a session. */
export default function Operator() {
  const { wallet, getClient } = useAuctionClient();
  const { busy, log, run } = useAction();
  const [baseMint, setBaseMint] = useState("");
  const [quoteMint, setQuoteMint] = useState("");
  const [lot, setLot] = useState(1_000_000);
  const [tick, setTick] = useState(10_000);
  const [market, setMarket] = useState("");
  const [interval, setIntervalSlots] = useState(100);
  const [batches, setBatches] = useState(600);

  if (!wallet) return <p className="text-sm text-stone-500">Connect the operator wallet.</p>;
  const m = () => new PublicKey(market);

  return (
    <div className="space-y-6">
      <section className="py-8 text-sm">
        <h2 className="font-semibold">1 · Create market (Solana)</h2>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <input className="field" placeholder="Tokenized stock mint" value={baseMint} onChange={(e) => setBaseMint(e.target.value)} />
          <input className="field" placeholder="Quote mint (USDC)" value={quoteMint} onChange={(e) => setQuoteMint(e.target.value)} />
          <label className="flex flex-col gap-1">Base atoms per lot<input type="number" className="field" value={lot} onChange={(e) => setLot(+e.target.value)} /></label>
          <label className="flex flex-col gap-1">Quote atoms per lot per tick<input type="number" className="field" value={tick} onChange={(e) => setTick(+e.target.value)} /></label>
        </div>
        <button disabled={busy} className="btn-primary mt-3" onClick={() => run("init market", async () => {
          const r = await (await getClient()).initMarket(new PublicKey(baseMint), new PublicKey(quoteMint), lot, tick);
          setMarket(r.market.toBase58());
          return r.market.toBase58();
        })}>Create</button>
      </section>

      <section className="py-8 text-sm">
        <h2 className="font-semibold">2 · Run a session</h2>
        <input className="field mt-3 w-full" placeholder="Market address" value={market} onChange={(e) => setMarket(e.target.value)} />
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <button disabled={busy} className="ab" onClick={() => run("delegate book + tape (Solana)", async () => (await getClient()).delegateBookAndTape(m(), await teeValidatorIdentity()))}>Delegate to Private ER</button>
          <label className="flex flex-col gap-1">ER slots per batch<input type="number" className="field w-28" value={interval} onChange={(e) => setIntervalSlots(+e.target.value)} /></label>
          <label className="flex flex-col gap-1">Batches<input type="number" className="field w-28" value={batches} onChange={(e) => setBatches(+e.target.value)} /></label>
          <button disabled={busy} className="ab ab-go" onClick={() => run("seal book + start crank (ER)", async () => (await getClient()).startSession(m(), interval, batches))}>Start session</button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button disabled={busy} className="ab" onClick={() => run("checkpoint tape (ER → Solana)", async () => (await (await getClient()).checkpointTape(m())).baseSig)}>Checkpoint tape</button>
          <button disabled={busy} className="ab" onClick={() => run("end session (ER → Solana)", async () => (await (await getClient()).endSession(m())).baseSig)}>End session</button>
          <button disabled={busy} className="ab" onClick={() => run("reopen (Solana)", async () => (await getClient()).reopenBook(m()))}>Reopen book</button>
        </div>
        <p className="mt-2 text-xs text-stone-500">~100 ER slots ≈ 1 s on devnet-tee. End session needs every order slot claimed.</p>
      </section>
      <Log lines={log} />
    </div>
  );
}
