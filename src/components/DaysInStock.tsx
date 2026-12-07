export function daysColor(d: number): string {
  return d >= 90 ? "var(--critical)" : "var(--text)";
}

export default function DaysInStock({ days, size = 14 }: { days: number; size?: number }) {
  return (
    <span className="num" style={{ color: daysColor(days), fontSize: size }}>
      {days}
    </span>
  );
}
