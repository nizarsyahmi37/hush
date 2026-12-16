import { PublicKey } from "@solana/web3.js";
import { HYDRA_EPHEMERAL_PROGRAM_ID, PERMISSION_PROGRAM_ID, PROGRAM_ID } from "./config";

const enc = (s: string) => new TextEncoder().encode(s);

export const marketPda = (baseMint: PublicKey, quoteMint: PublicKey, authority: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [enc("market"), baseMint.toBytes(), quoteMint.toBytes(), authority.toBytes()],
    PROGRAM_ID,
  )[0];

export const bookPda = (market: PublicKey) =>
  PublicKey.findProgramAddressSync([enc("book"), market.toBytes()], PROGRAM_ID)[0];

export const tapePda = (market: PublicKey) =>
  PublicKey.findProgramAddressSync([enc("tape"), market.toBytes()], PROGRAM_ID)[0];

export const traderPda = (market: PublicKey, owner: PublicKey) =>
  PublicKey.findProgramAddressSync([enc("trader"), market.toBytes(), owner.toBytes()], PROGRAM_ID)[0];

/** ER-local EphemeralPermission: `[b"permission:", account]` under the Permission Program. */
export const permissionPda = (account: PublicKey) =>
  PublicKey.findProgramAddressSync([enc("permission:"), account.toBytes()], PERMISSION_PROGRAM_ID)[0];

/** Sponsor-bound Hydra crank: `[b"crank", sponsor, seed]` under the Hydra ephemeral program. */
export const crankPda = (sponsor: PublicKey, seed: Uint8Array) =>
  PublicKey.findProgramAddressSync([enc("crank"), sponsor.toBytes(), seed], HYDRA_EPHEMERAL_PROGRAM_ID)[0];
