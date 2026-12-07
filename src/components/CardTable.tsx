"use client";
import { useEffect, useRef, useState } from "react";
import { justSold } from "@/lib/ids";
import type { CardView } from "@/lib/views";
import DaysInStock from "./DaysInStock";
import Price from "./Price";
import StatusChip from "./StatusChip";

const FILTERS = ["All", "Listed", "Held", "Sold", "Needs review"] as const;
type Filter = (typeof FILTERS)[number];

function slotLabel(s: string | null): string {
  if (!s) return "No slot";
  const m = /^([A-Z])-?(\d+)$/i.exec(s.trim());
  return m ? `Case ${m[1].toUpperCase()}, slot ${Number(m[2])}` : s;
}

export default function CardTable({ initial, store, reviewIds = [] }: { initial: CardView[]; store: "ALL" | "WV" | "UWS"; reviewIds?: number[] }) {
  const [cards, setCards] = useState(initial);
  const [filter, setFilter] = useState<Filter>("All");
  const [flash, setFlash] = useState<Record<number, string>>(() =>
    Object.fromEntries(initial.filter((c) => c.status === "sold" && justSold(c)).map((c) => [c.id, "flash-sold"])),
  );
  const prev = useRef(new Map(initial.map((c) => [c.id, c.status])));
  const review = new Set(reviewIds);

  useEffect(() => {
    const id = setInterval(async () => {
      try {
        const r = await fetch("/api/cards", { cache: "no-store" });
        const { cards: next } = (await r.json()) as { cards: CardView[] };
        const changed: Record<number, string> = {};
        for (const c of next) {
          const p = prev.current.get(c.id);
          if (p && p !== c.status && c.status === "sold") changed[c.id] = "flash-sold";
          prev.current.set(c.id, c.status);
        }
        if (Object.keys(changed).length) {
          setFlash((f) => ({ ...f, ...changed }));
          setTimeout(() => setFlash((f) => {
            const n = { ...f };
            for (const k of Object.keys(changed)) delete n[Number(k)];
            return n;
          }), 1500);
        }
        setCards(next);
      } catch {}
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const inStore = cards.filter((c) => store === "ALL" || c.locationId === store);
  const match = (c: CardView, f: Filter) =>
    f === "All" ? true : f === "Needs review" ? review.has(c.id) && c.status === "listed" : c.status === f.toLowerCase();
  const rows = inStore.filter((c) => match(c, filter));

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", padding: "14px 16px", borderBottom: "1px solid var(--border)" }}>
        <div className="tabs" role="tablist" aria-label="Filter">
          {FILTERS.map((f) => (
            <button key={f} type="button" role="tab" className="tab" aria-selected={filter === f} onClick={() => setFilter(f)}>
              {f} <span className="num" style={{ fontWeight: 500, opacity: 0.7, marginLeft: 2 }}>{inStore.filter((c) => match(c, f)).length}</span>
            </button>
          ))}
        </div>
      </div>
      <table className="data-table" style={{ tableLayout: "fixed" }}>
        <thead>
          <tr>
            <th>Card</th>
            <th style={{ width: 84 }}>Grade</th>
            <th style={{ width: 150 }}>Location</th>
            <th className="right" style={{ width: 88 }}>Price</th>
            <th className="right" style={{ width: 64 }}>Days</th>
            <th style={{ width: 136 }}>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id} className={flash[c.id]} data-sku={c.sku}>
              <td style={{ height: 72 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                  {c.thumbUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.thumbUrl} alt="" width={40} height={56} style={{ width: 40, height: 56, objectFit: "cover", borderRadius: 6, flex: "none", border: "1px solid var(--border)", opacity: c.status === "sold" ? 0.55 : 1 }} />
                  ) : <div style={{ width: 40, height: 56, borderRadius: 6, background: "var(--surface-muted)", flex: "none" }} />}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.name}</div>
                    <div className="muted" style={{ fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {c.sku} · {c.number}{c.language === "JP" ? ", Japanese" : ""}, {c.setName}
                    </div>
                  </div>
                </div>
              </td>
              <td style={{ whiteSpace: "nowrap" }}>{c.grade ?? <span className="muted">Raw</span>}</td>
              <td style={{ whiteSpace: "nowrap" }}>
                <div>{c.locationName}</div>
                <div className="muted" style={{ fontSize: 13 }}>{slotLabel(c.caseSlot)}</div>
              </td>
              <td className="right"><Price cents={c.priceCents} muted={c.status === "sold"} /></td>
              <td className="right"><DaysInStock days={c.days} /></td>
              <td><StatusChip status={c.status === "listed" && review.has(c.id) ? "review" : c.status} /></td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr><td colSpan={6} className="muted" style={{ textAlign: "center" }}>No cards match this filter.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
