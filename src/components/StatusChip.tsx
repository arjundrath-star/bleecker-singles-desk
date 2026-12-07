const STYLES = {
  listed: { label: "Listed", color: "var(--green)" },
  held: { label: "Held", color: "var(--amber)" },
  sold: { label: "Sold", color: "var(--muted)" },
  pull: { label: "Pull now", color: "var(--orange)" },
} as const;

export default function StatusChip({ status }: { status: keyof typeof STYLES }) {
  const s = STYLES[status];
  return (
    <span
      className="inline-flex items-center gap-2 font-semibold"
      style={{ color: s.color, border: `1px solid ${s.color}`, borderRadius: 6, padding: "2px 10px", fontSize: 16, whiteSpace: "nowrap" }}
    >
      <span aria-hidden style={{ width: 8, height: 8, borderRadius: 999, background: s.color }} />
      {s.label}
    </span>
  );
}
