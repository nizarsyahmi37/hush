import { PublicKey } from "@solana/web3.js";

const env = (key: string, fallback: string) =>
  (typeof process !== "undefined" && process.env[key]) || fallback;

export const BASE_RPC = env("NEXT_PUBLIC_BASE_RPC", "https://rpc.magicblock.app/devnet");
export const ROUTER_RPC = env("NEXT_PUBLIC_ROUTER_RPC", "https://devnet-router.magicblock.app/");
export const TEE_RPC = env("NEXT_PUBLIC_TEE_RPC", "https://devnet-tee.magicblock.app").replace(/\/$/, "");
export const TEE_WS = env("NEXT_PUBLIC_TEE_WS", "wss://devnet-tee.magicblock.app").replace(/\/$/, "");

export const PROGRAM_ID = new PublicKey(
  env("NEXT_PUBLIC_PROGRAM_ID", "9mhtVfX7pJjgzdW7AUyw95kySVxuqfCE8eLvNKoVC1jj"),
);

// MagicBlock programs (MagicBlock dev skill + ephemeral-rollups-sdk 0.20.2 consts).
export const PERMISSION_PROGRAM_ID = new PublicKey("ACLseoPoyC3cBqoUtkbjZ4aDrkurZW86v19pXz2XQnp1");
export const HYDRA_EPHEMERAL_PROGRAM_ID = new PublicKey("eHyd5BU8QffvHi4GnXwxrK4WpS7pM2x9UGKHBWii7mf");

export const SIDE_BID = 0;
export const SIDE_ASK = 1;
