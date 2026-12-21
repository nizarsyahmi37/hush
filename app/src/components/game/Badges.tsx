"use client";

import { BADGES } from "@/lib/game";

/** The badge shelf: earned ones are lit, the rest show how to get them. */
export function Badges({ earned }: { earned: Set<string> }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {BADGES.map((b) => {
        const got = earned.has(b.id);
        return (
          <li
            key={b.id}
            className={`group rounded-[14px] border-2 p-3 text-center transition-transform duration-200 hover:-translate-y-0.5 ${
              got ? "border-khaki bg-sprout shadow-[0_3px_0_var(--color-khaki)]" : "border-dashed border-reed"
            }`}
          >
            <span aria-hidden className={`wide block text-lg font-extrabold ${got ? "pop text-leaf" : "text-reed"}`}>{got ? b.glyph : "???"}</span>
            <span className={`mt-1 block text-sm font-bold ${got ? "" : "text-moss"}`}>{b.name}</span>
            <span className="hint mt-1 block text-[0.78rem] leading-snug">{got ? "Earned" : b.how}</span>
          </li>
        );
      })}
    </ul>
  );
}
