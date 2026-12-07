"use client";
import { useEffect, useRef, useState } from "react";
import type { EventRow } from "@/lib/events";

function stamp(iso: string): string {
  const d = new Date(iso);
  const sameDay = new Date().toDateString() === d.toDateString();
  return sameDay
    ? d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
}

const COLORS: Record<string, string> = {
  sold: "#6B7280", sale_rejected: "var(--critical)", ticket_opened: "var(--critical)",
  listed: "var(--success)", reprice_approved: "var(--info)", held: "var(--warning)",
};

function withSkus(msg: string) {
  return msg.split(/(BT-\d{6})/).map((part, i) =>
    /^BT-\d{6}$/.test(part) ? <span key={i} style={{ whiteSpace: "nowrap" }}>{part}</span> : part,
  );
}

export default function EventFeed({ initial }: { initial: EventRow[] }) {
  const [events, setEvents] = useState(initial);
  const last = useRef(initial.reduce((m, e) => Math.max(m, e.id), 0));
  const [fresh, setFresh] = useState<Set<number>>(new Set());

  useEffect(() => {
    const id = setInterval(async () => {
      try {
        const r = await fetch(`/api/events?after=${last.current}`, { cache: "no-store" });
        const { events: next } = (await r.json()) as { events: EventRow[] };
        if (next.length) {
          last.current = Math.max(last.current, ...next.map((e) => e.id));
          setFresh(new Set(next.map((e) => e.id)));
          setEvents((prev) => [...next, ...prev].slice(0, 60));
        }
      } catch {}
    }, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <section aria-label="Activity" className="card" style={{ padding: 20 }}>
      <h2 className="card-title" style={{ marginBottom: 10 }}>Activity</h2>
      <ol style={{ display: "grid", maxHeight: "calc(100vh - 420px)", minHeight: 240, overflow: "hidden" }}>
        {events.map((e) => (
          <li
            key={e.id}
            className={fresh.has(e.id) && e.type === "sale_rejected" ? "flash-red" : fresh.has(e.id) ? "fade-in" : undefined}
            style={{ padding: "8px 0", fontSize: 13.5, lineHeight: 1.45, display: "grid", gridTemplateColumns: "58px 12px 1fr", gap: 8, alignItems: "start", borderRadius: 6 }}
          >
            <span className="num muted" style={{ fontSize: 12.5, fontWeight: 500, paddingTop: 1 }}>{stamp(e.created_at)}</span>
            <span aria-hidden className="dot" style={{ width: 8, height: 8, marginTop: 6, background: COLORS[e.type] ?? "#D1D5DB" }} />
            <span>{withSkus(e.message)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
