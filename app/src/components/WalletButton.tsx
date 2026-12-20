"use client";

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";

const short = (s: string) => `${s.slice(0, 4)}…${s.slice(-4)}`;

/** [ connect wallet ], or the short address with a quiet disconnect. */
export function WalletButton({ label = "connect wallet", className = "" }: { label?: string; className?: string }) {
  const { publicKey, disconnect, connecting } = useWallet();
  const { setVisible } = useWalletModal();
  const [open, setOpen] = useState(false);

  if (!publicKey)
    return (
      <button className={`key ${className || "key-small"}`} onClick={() => setVisible(true)} disabled={connecting}>
        {connecting ? "connecting" : label}
      </button>
    );
  return (
    <span className="inline-flex items-center gap-3">
      <button className="key key-quiet key-small" aria-expanded={open} onClick={() => setOpen((o) => !o)} title={publicKey.toBase58()}>
        <span aria-hidden className="inline-block h-2 w-2 rounded-full bg-fern" />
        {short(publicKey.toBase58())}
      </button>
      {open && (
        <button className="ab ab-stop settle" onClick={() => { setOpen(false); disconnect(); }}>
          disconnect
        </button>
      )}
    </span>
  );
}
