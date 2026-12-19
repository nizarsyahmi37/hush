/**
 * Devnet faucet for the practice markets: test shares of one market, test USDC
 * (shared by every market) and a little SOL. POST {wallet, market?}.
 * Signs with the demo keeper (mint authority of both test mints). Devnet only.
 */
import { NextResponse } from "next/server";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { baseConnection } from "@/lib/connections";
import { MARKETS, findMarket } from "@/lib/markets";

export const runtime = "nodejs";
export const maxDuration = 60;

const SHARES = 10n * 1_000_000n; // 10 shares
const USDC = 2_500n * 1_000_000n; // $2,500
const SOL_TARGET = 0.025 * LAMPORTS_PER_SOL; // joining + trading uses ~0.016 SOL
const COOLDOWN_MS = 5 * 60_000;
const lastDrip = new Map<string, number>();

/** Send and keep rebroadcasting until confirmed; devnet drops transactions now and then. */
async function sendReliably(conn: Connection, tx: Transaction, signer: Keypair) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
    tx.recentBlockhash = blockhash;
    tx.feePayer = signer.publicKey;
    tx.signatures = [];
    tx.sign(signer);
    const raw = tx.serialize();
    const sig = await conn.sendRawTransaction(raw, { maxRetries: 0 });
    while ((await conn.getBlockHeight("confirmed")) <= lastValidBlockHeight) {
      const st = (await conn.getSignatureStatus(sig)).value;
      if (st?.err) throw new Error(`faucet tx failed: ${JSON.stringify(st.err)}`);
      if (st?.confirmationStatus === "confirmed" || st?.confirmationStatus === "finalized") return sig;
      await conn.sendRawTransaction(raw, { skipPreflight: true, maxRetries: 0 }).catch(() => {});
      await new Promise((r) => setTimeout(r, 2_000));
    }
  }
  throw new Error("devnet did not confirm the faucet transaction, try again");
}

function keeper() {
  const raw = process.env.KEEPER_SECRET_KEY;
  return raw ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw))) : null;
}

export async function POST(req: Request) {
  const kp = keeper();
  if (!kp || !MARKETS.length) return NextResponse.json({ error: "faucet not configured" }, { status: 503 });

  let user: PublicKey;
  let body: { wallet?: string; market?: string };
  try {
    body = (await req.json()) as { wallet?: string; market?: string };
    user = new PublicKey(body.wallet ?? "");
  } catch {
    return NextResponse.json({ error: "invalid wallet" }, { status: 400 });
  }
  const pm = body.market ? findMarket(body.market) : MARKETS[0];
  if (!pm) return NextResponse.json({ error: "not a practice market" }, { status: 400 });
  const id = `${user.toBase58()}:${pm.symbol}`;
  const wait = (lastDrip.get(id) ?? 0) + COOLDOWN_MS - Date.now();
  if (wait > 0) return NextResponse.json({ error: `try again in ${Math.ceil(wait / 1000)}s` }, { status: 429 });
  lastDrip.set(id, Date.now());

  const conn = baseConnection();
  const tx = new Transaction();
  for (const [mint, amount] of [[pm.baseMint, SHARES], [pm.quoteMint, USDC]] as const) {
    const ata = getAssociatedTokenAddressSync(mint, user);
    tx.add(createAssociatedTokenAccountIdempotentInstruction(kp.publicKey, ata, user, mint));
    tx.add(createMintToInstruction(mint, ata, kp.publicKey, amount));
  }
  const balance = await conn.getBalance(user);
  if (balance < SOL_TARGET) {
    tx.add(SystemProgram.transfer({ fromPubkey: kp.publicKey, toPubkey: user, lamports: SOL_TARGET - balance }));
  }
  try {
    const sig = await sendReliably(conn, tx, kp);
    return NextResponse.json({ sig, symbol: pm.symbol, shares: 10, usdc: 2500, sol: balance < SOL_TARGET ? (SOL_TARGET - balance) / LAMPORTS_PER_SOL : 0 });
  } catch (e) {
    lastDrip.delete(id);
    return NextResponse.json({ error: (e as Error).message.split("\n")[0] }, { status: 500 });
  }
}
