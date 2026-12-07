export type SourceKind = "Live" | "Sample data" | "Simulated" | "Demo data" | string;

export default function SourceTag({ kind, light }: { kind: SourceKind; light?: boolean }) {
  const color = kind === "Live" ? "var(--green)" : light ? "#55577a" : "var(--muted)";
  return (
    <span
      style={{ color, border: `1px solid ${color}`, borderRadius: 6, padding: "1px 8px", fontSize: 15, fontWeight: 600, whiteSpace: "nowrap" }}
    >
      {kind}
    </span>
  );
}
