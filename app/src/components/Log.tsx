export function Log({ lines }: { lines: string[] }) {
  if (!lines.length) return null;
  return (
    <ul className="mt-6 space-y-1 text-[0.857rem]">
      {lines.map((l, i) => (
        <li key={i} className={`${l.startsWith("✗") ? "text-rust" : "text-moss"} ${i === 0 ? "settle" : ""}`}>{l}</li>
      ))}
    </ul>
  );
}
