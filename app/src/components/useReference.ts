"use client";

import { useEffect, useState } from "react";
import type { Reference } from "@/lib/reference";

let shared: { at: number; data: Record<string, Reference | null> } | null = null;
let inflight: Promise<Record<string, Reference | null>> | null = null;

async function load() {
  if (shared && Date.now() - shared.at < 30_000) return shared.data;
  inflight ??= fetch("/api/reference")
    .then((r) => r.json() as Promise<Record<string, Reference | null>>)
    .then((data) => {
      shared = { at: Date.now(), data };
      return data;
    })
    .finally(() => (inflight = null));
  return inflight;
}

/** The real stock price a practice market follows, refreshed every 30 s. */
export function useReference(symbol: string | undefined) {
  const [ref, setRef] = useState<Reference | null>(symbol && shared ? (shared.data[symbol] ?? null) : null);
  useEffect(() => {
    if (!symbol) return;
    let stop = false;
    const tick = () => load().then((d) => !stop && setRef(d[symbol] ?? null)).catch(() => {});
    tick();
    const id = setInterval(tick, 30_000);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [symbol]);
  return ref;
}
