"use client";
import { useEffect, useRef, useState } from "react";
import type { EventRow } from "@/lib/events";

function stamp(iso: string): string {
  const d = new Date(iso);
  const sameDay = new Date().toDateString() === d.toDateString();
  return sameDay
    ? d.toLocaleTimeString("en-US", { hour12: false, timeZone: "America/New_York" })
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
}

const COLORS: Record<string, string> = {
  sold: "var(--orange)", sale_rejected: "var(--red)", ticket_opened: "var(--orange)",
  listed: "var(--green)", reprice_approved: "var(--violet)", held: "var(--amber)",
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
    <section aria-label="Activity" className="panel" style={{ padding: "16px 18px", position: "sticky", top: 20 }}>
      <h2 style={{ fontWeight: 700, fontSize: 20, marginBottom: 8 }}>Activity</h2>
      <ol style={{ display: "grid", gap: 0, maxHeight: "calc(100vh - 230px)", overflow: "hidden" }}>
        {events.map((e) => (
          <li
            key={e.id}
            className={fresh.has(e.id) && e.type === "sale_rejected" ? "flash-red" : undefined}
            style={{ padding: "9px 0", borderTop: "1px solid var(--line)", fontSize: 16, lineHeight: 1.4, display: "grid", gridTemplateColumns: "74px 1fr", gap: 10 }}
          >
            <span className="condensed" style={{ color: "var(--muted)", fontSize: 16, fontWeight: 700 }}>{stamp(e.created_at)}</span>
            <span style={{ borderLeft: `3px solid ${COLORS[e.type] ?? "var(--line)"}`, paddingLeft: 10 }}>{withSkus(e.message)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
