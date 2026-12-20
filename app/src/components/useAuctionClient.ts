"use client";

import { useCallback, useState } from "react";
import { useAnchorWallet, useConnection, useWallet } from "@solana/wallet-adapter-react";
import { AuctionClient } from "@/lib/client";
import { teeConnection } from "@/lib/connections";

/**
 * Builds the dual-connection client lazily: the TEE connection needs one
 * wallet signature (auth challenge), so it is requested on first ER action.
 */
export function useAuctionClient() {
  const wallet = useAnchorWallet();
  const { signMessage } = useWallet();
  const { connection } = useConnection();
  const [client, setClient] = useState<AuctionClient | null>(null);

  const getClient = useCallback(async () => {
    if (client && wallet && client.me.equals(wallet.publicKey)) return client;
    if (!wallet || !signMessage) throw new Error("Connect a wallet that supports signMessage");
    const er = await teeConnection(wallet.publicKey, signMessage);
    const c = new AuctionClient(wallet, connection, er);
    setClient(c);
    return c;
  }, [client, wallet, signMessage, connection]);

  return { wallet, getClient };
}
