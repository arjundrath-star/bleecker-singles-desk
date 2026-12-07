"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { TicketView } from "@/lib/views";

/** Shows "Pull now" when an online order opens a pull ticket. Staff screens and the POS panel only. */
export default function Toast() {
  const pathname = usePathname();
  const hidden = pathname.startsWith("/store");
  const seen = useRef<number | null>(null);
  const [ticket, setTicket] = useState<TicketView | null>(null);

  useEffect(() => {
    if (hidden) return;
    let stop = false;
    const tick = async () => {
      try {
        const r = await fetch("/api/tickets", { cache: "no-store" });
        const { tickets } = (await r.json()) as { tickets: TicketView[] };
        const max = tickets.reduce((m, t) => Math.max(m, t.id), 0);
        const stored = Number(sessionStorage.getItem("sd_seen_ticket") ?? 0);
        if (seen.current === null) seen.current = Math.max(max, stored);
        const fresh = tickets.filter((t) => t.id > (seen.current ?? 0)).sort((a, b) => b.id - a.id)[0];
        if (fresh && !stop) {
          seen.current = fresh.id;
          sessionStorage.setItem("sd_seen_ticket", String(fresh.id));
          setTicket(fresh);
          setTimeout(() => setTicket((t) => (t?.id === fresh.id ? null : t)), 7000);
        }
      } catch {}
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [hidden]);

  if (hidden || !ticket) return null;
  const c = ticket.card;
  return (
    <div
      role="status"
      className="toast-in"
      style={{
        position: "fixed", right: 32, bottom: 32, zIndex: 50, width: 420, background: "var(--surface)",
        border: "1px solid var(--border)", borderLeft: "4px solid var(--critical)", borderRadius: 14, padding: "16px 20px",
        boxShadow: "var(--shadow-pop)", color: "var(--text)",
      }}
    >
      <div style={{ fontSize: 15, fontWeight: 500, lineHeight: 1.45 }}>
        <span style={{ color: "#B91C1C", fontWeight: 600 }}>Pull now:</span> {c.label}, {c.locationName}, {c.caseSlot}
      </div>
      <div style={{ color: "var(--text-muted)", fontSize: 13.5, marginTop: 6 }}>
        Online order {ticket.orderRef}. <a href="/tickets" style={{ color: "var(--accent-strong)", fontWeight: 600 }}>Open pull tickets</a>
      </div>
    </div>
  );
}
