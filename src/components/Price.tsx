import { money } from "@/lib/ids";

/** Plain price: tabular numbers, weight 600. */
export default function Price({ cents, muted, size = 14, strike }: { cents: number; muted?: boolean; size?: number; strike?: boolean }) {
  return (
    <span className="num" style={{ fontSize: size, color: muted ? "var(--text-muted)" : "var(--text)", textDecoration: strike ? "line-through" : undefined, whiteSpace: "nowrap" }}>
      {money(cents)}
    </span>
  );
}
