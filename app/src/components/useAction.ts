"use client";

import { useState } from "react";

/** Runs an async action and keeps a short log line for the UI. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      const out = await fn();
      setLog((l) => [`✓ ${label}${typeof out === "string" ? `: ${out.slice(0, 16)}…` : ""}`, ...l].slice(0, 12));
      return out;
    } catch (e) {
      setLog((l) => [`✗ ${label}: ${(e as Error).message}`, ...l].slice(0, 12));
    } finally {
      setBusy(false);
    }
  };
  return { busy, log, run };
}
