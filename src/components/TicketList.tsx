"use client";
import { useEffect, useState } from "react";
import type { TicketView } from "@/lib/views";
import { CheckCircle2 } from "lucide-react";
import StatusChip from "./StatusChip";

export default function TicketList({ initial }: { initial: TicketView[] }) {
  const [tickets, setTickets] = useState(initial);
  const [done, setDone] = useState<Record<number, TicketView>>({});

  useEffect(() => {
    const id = setInterval(async () => {
      try {
        const r = await fetch("/api/tickets", { cache: "no-store" });
        setTickets(((await r.json()) as { tickets: TicketView[] }).tickets);
      } catch {}
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const rows = [...tickets.filter((t) => !done[t.id]), ...Object.values(done)];
  if (rows.length === 0) return <div className="card" style={{ padding: 28, color: "var(--text-muted)" }}>No open pull tickets. Online orders for singles appear here.</div>;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {rows.map((t) => {
        const pulled = !!done[t.id];
        return (
          <div key={t.id} className={`card${pulled ? "" : " step-in"}`} style={{ display: "grid", gridTemplateColumns: "80px minmax(0, 1fr) auto", gap: 24, alignItems: "center", padding: 20, opacity: pulled ? 0.65 : 1, transition: "opacity 180ms ease-out" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={t.card.thumbUrl ?? ""} alt="" style={{ width: 80, height: 110, objectFit: "cover", borderRadius: 8, border: "1px solid var(--border)" }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 13 }}>
                {pulled ? <StatusChip status="sold" /> : <StatusChip status="pull" />}
                <span className="muted">Online order {t.orderRef} · open {Math.max(0, Math.round((Date.now() - new Date(t.createdAt).getTime()) / 60000))} min</span>
              </div>
              <div style={{ fontSize: 24, fontWeight: 600, lineHeight: 1.25, marginTop: 8, letterSpacing: "-0.01em" }}>{t.card.locationName}, {t.card.caseSlot}</div>
              <div style={{ fontSize: 14, marginTop: 4, color: "#374151" }}>
                {t.card.label} <span className="muted">· {t.card.sku}</span>
              </div>
            </div>
            {pulled ? (
              <span style={{ display: "flex", alignItems: "center", gap: 6, color: "#15803D", fontWeight: 600 }}><CheckCircle2 size={18} strokeWidth={1.75} />Marked pulled</span>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  const r = await fetch("/api/tickets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ticketId: t.id }) });
                  if (r.ok) setDone((d) => ({ ...d, [t.id]: t }));
                }}
              >
                Mark pulled
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
