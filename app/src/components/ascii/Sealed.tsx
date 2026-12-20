"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "./useReducedMotion";

const GLYPHS = "#%=";

/** A strip of shifting hatch marks: an order nobody can read. */
export function Sealed({ length = 8 }: { length?: number }) {
  const reduced = useReducedMotion();
  const [s, setS] = useState(() => "#%".repeat(Math.ceil(length / 2)).slice(0, length));
  useEffect(() => {
    if (reduced) return;
    const id = setInterval(() => {
      setS((prev) => {
        const a = prev.split("");
        const k = Math.floor(Math.random() * a.length);
        a[k] = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        return a.join("");
      });
    }, 140);
    return () => clearInterval(id);
  }, [reduced, length]);
  return <span aria-label="sealed" className="text-moss">{s}</span>;
}
