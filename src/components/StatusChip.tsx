const STYLES = {
  listed: { label: "Listed", color: "#15803D", bg: "var(--success-soft)" },
  held: { label: "Held", color: "var(--warning)", bg: "var(--warning-soft)" },
  sold: { label: "Sold", color: "#4B5563", bg: "#F3F4F6" },
  pull: { label: "Pull now", color: "#B91C1C", bg: "var(--critical-soft)" },
  review: { label: "Needs review", color: "#1D4ED8", bg: "var(--info-soft)" },
} as const;

export type ChipStatus = keyof typeof STYLES;

export default function StatusChip({ status }: { status: ChipStatus }) {
  const s = STYLES[status];
  return (
    <span className="pill" style={{ color: s.color, background: s.bg }}>
      <span aria-hidden className="dot" />
      {s.label}
    </span>
  );
}
