/**
 * MagicBlock Session Keys (SessionTokenV2 via @magicblock-labs/gum-sdk).
 * One wallet signature creates a short-lived session on Solana; the session key
 * then signs order entry, cancel, claim and receipt sync on the Private ER.
 * Withdrawals and leaving the rollup stay wallet-only (enforced by the program).
 */
import { AnchorProvider, BN } from "@coral-xyz/anchor";
import { SessionTokenManager } from "@magicblock-labs/gum-sdk";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, Transaction } from "@solana/web3.js";
import { PROGRAM_ID } from "./config";
import type { SignerWallet, TradingSession } from "./client";

const SESSION_TOKEN_SEED = "session_token_v2";

export function sessionTokenPda(sessionSigner: PublicKey, authority: PublicKey, gplSessionProgram: PublicKey) {
  return PublicKey.findProgramAddressSync(
    [new TextEncoder().encode(SESSION_TOKEN_SEED), PROGRAM_ID.toBytes(), sessionSigner.toBytes(), authority.toBytes()],
    gplSessionProgram,
  )[0];
}

/** Build (but don't send) a createSessionV2 instruction plus its new session key. */
export async function buildCreateSessionIx(wallet: SignerWallet, baseConnection: Connection, seconds = 60 * 60, topUpSol = 0.01) {
  const provider = new AnchorProvider(baseConnection, wallet as ConstructorParameters<typeof AnchorProvider>[1], {
    commitment: "confirmed",
  });
  // gum-sdk is typed against an older Anchor; the runtime shape is compatible.
  const manager = new SessionTokenManager(provider as never, baseConnection);
  const keypair = Keypair.generate();
  const validUntil = Math.floor(Date.now() / 1000) + seconds;
  const ix = await manager.program.methods
    .createSessionV2(true, new BN(validUntil), new BN(Math.round(topUpSol * LAMPORTS_PER_SOL)))
    .accounts({
      targetProgram: PROGRAM_ID,
      sessionSigner: keypair.publicKey,
      feePayer: wallet.publicKey,
      authority: wallet.publicKey,
    })
    .instruction();
  const session: TradingSession = {
    keypair,
    token: sessionTokenPda(keypair.publicKey, wallet.publicKey, manager.program.programId),
    validUntil,
  };
  return { ix, session };
}

/** BASE: create a session valid for `seconds`, topping the session key up with a little SOL. */
export async function createTradingSession(
  wallet: SignerWallet,
  baseConnection: Connection,
  seconds = 60 * 60,
  topUpSol = 0.01,
): Promise<TradingSession> {
  const { ix, session } = await buildCreateSessionIx(wallet, baseConnection, seconds, topUpSol);
  const tx = new Transaction().add(ix);
  const { blockhash, lastValidBlockHeight } = await baseConnection.getLatestBlockhash();
  tx.recentBlockhash = blockhash;
  tx.feePayer = wallet.publicKey;
  tx.partialSign(session.keypair);
  const signed = await wallet.signTransaction(tx);
  const sig = await baseConnection.sendRawTransaction(signed.serialize());
  const res = await baseConnection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
  if (res.value.err) throw new Error(`createSessionV2 failed: ${JSON.stringify(res.value.err)}`);
  return session;
}
