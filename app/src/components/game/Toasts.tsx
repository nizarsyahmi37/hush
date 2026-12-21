"use client";

import { useEffect, useState } from "react";
import { Burst } from "./Burst";

export type Cheer = { id: number; title: string; body: string; tone: "fill" | "badge" | "level" };

/** One celebration at a time, at the bottom of the screen, with confetti. */
export function Toasts({ queue, onDone }: { queue: Cheer[]; onDone: (id: number) => void }) {
  const head = queue[0];
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!head) return;
    setLeaving(false);
    const a = setTimeout(() => setLeaving(true), 3000);
    const b = setTimeout(() => onDone(head.id), 3300);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [head, onDone]);
  if (!head) return null;
  const bg = head.tone === "level" ? "bg-sun" : head.tone === "badge" ? "bg-sprout" : "bg-fern";
  return (
    <div
      key={head.id}
      role="status"
      className={`toast fixed bottom-6 left-1/2 z-50 w-[min(26rem,calc(100vw-2rem))] transition-opacity duration-300 ${leaving ? "opacity-0" : ""}`}
    >
      <div className={`relative rounded-[16px] border-2 border-khaki ${bg} px-5 py-4 shadow-[0_5px_0_var(--color-khaki)]`}>
        <Burst />
        <p className="wide font-extrabold">{head.title}</p>
        <p className="text-sm">{head.body}</p>
      </div>
    </div>
  );
}
