"use client";
import { useEffect, useState } from "react";
import type { TicketView } from "@/lib/views";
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
  if (rows.length === 0) return <div className="panel" style={{ padding: 28, color: "var(--muted)" }}>No open pull tickets. Online orders for singles appear here.</div>;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {rows.map((t) => {
        const pulled = !!done[t.id];
        return (
          <div key={t.id} className="panel" style={{ display: "grid", gridTemplateColumns: "110px 1fr auto", gap: 28, alignItems: "center", padding: 20, opacity: pulled ? 0.6 : 1 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={t.card.thumbUrl ?? ""} alt="" style={{ width: 110, height: 147, objectFit: "cover", borderRadius: 6 }} />
            <div>
              <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                {pulled ? <StatusChip status="sold" /> : <StatusChip status="pull" />}
                <span style={{ color: "var(--muted)" }}>Online order {t.orderRef}</span>
              </div>
              <div style={{ fontSize: 32, fontWeight: 800, lineHeight: 1.2, marginTop: 8 }}>{t.card.locationName}, {t.card.caseSlot}</div>
              <div style={{ fontSize: 20, marginTop: 4 }}>
                {t.card.label} <span className="condensed" style={{ color: "var(--muted)" }}>{t.card.sku}</span>
              </div>
            </div>
            {pulled ? (
              <span style={{ color: "var(--green)", fontWeight: 700, fontSize: 20 }}>Marked pulled</span>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                style={{ fontSize: 20, padding: "14px 24px" }}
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
