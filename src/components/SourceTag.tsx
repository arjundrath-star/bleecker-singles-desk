export type SourceKind = "Live" | "Sample data" | "Simulated" | "Demo data" | string;

export default function SourceTag({ kind }: { kind: SourceKind; light?: boolean }) {
  return (
    <span className="pill" style={{ border: "1px solid var(--border)", color: "var(--text-muted)", background: "var(--surface)", padding: "1px 8px", fontSize: 12 }}>
      {kind === "Live" && <span aria-hidden className="dot" style={{ background: "var(--success)" }} />}
      {kind}
    </span>
  );
}
