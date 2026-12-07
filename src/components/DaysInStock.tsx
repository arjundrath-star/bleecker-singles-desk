export function daysColor(d: number): string {
  if (d >= 90) return "var(--red)";
  if (d >= 60) return "var(--amber)";
  if (d >= 30) return "#D9B978"; // muted amber
  return "var(--ink)";
}

export default function DaysInStock({ days, size = 17 }: { days: number; size?: number }) {
  return (
    <span className="condensed" style={{ color: daysColor(days), fontSize: size + 3 }}>
      {days}
    </span>
  );
}
