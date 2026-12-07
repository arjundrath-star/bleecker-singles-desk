"use client";
import { useEffect, useRef, useState } from "react";
import { justSold } from "@/lib/ids";
import type { CardView } from "@/lib/views";
import DaysInStock from "./DaysInStock";
import PriceSticker from "./PriceSticker";
import StatusChip from "./StatusChip";

const th: React.CSSProperties = { textAlign: "left", fontWeight: 600, color: "var(--muted)", fontSize: 15, padding: "12px 12px" };
const td: React.CSSProperties = { padding: "10px 12px", borderTop: "1px solid var(--line)", fontSize: 17, verticalAlign: "middle" };

export default function CardTable({ initial, store }: { initial: CardView[]; store: "ALL" | "WV" | "UWS" }) {
  const [cards, setCards] = useState(initial);
  const [flash, setFlash] = useState<Record<number, string>>(() =>
    Object.fromEntries(initial.filter((c) => c.status === "sold" && justSold(c)).map((c) => [c.id, "flash-sold"])),
  );
  const prev = useRef(new Map(initial.map((c) => [c.id, c.status])));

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

  const rows = cards.filter((c) => store === "ALL" || c.locationId === store);

  return (
    <table style={{ width: "100%", borderCollapse: "collapse" }}>
      <thead>
        <tr>
          <th style={{ ...th, width: 70 }}>Photo</th>
          <th style={th}>Card</th>
          <th style={th}>Grade</th>
          <th style={th}>Where</th>
          <th style={th}>Price</th>
          <th style={{ ...th, textAlign: "right" }}>Days</th>
          <th style={th}>Status</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((c) => (
          <tr key={c.id} className={flash[c.id]} data-sku={c.sku}>
            <td style={td}>
              {c.thumbUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.thumbUrl} alt="" width={44} height={60} style={{ width: 44, height: 60, objectFit: "cover", borderRadius: 4, opacity: c.status === "sold" ? 0.5 : 1 }} />
              ) : null}
            </td>
            <td style={td}>
              <div style={{ fontWeight: 600 }}>{c.name}</div>
              <div style={{ color: "var(--muted)", fontSize: 15 }}>
                <span className="condensed" style={{ fontSize: 16, color: "var(--muted)" }}>{c.sku}</span>
                {"  "}{c.number}{c.language === "JP" ? ", Japanese" : ""}, {c.setName}
              </div>
            </td>
            <td style={td}>{c.grade ?? <span style={{ color: "var(--muted)" }}>Raw</span>}</td>
            <td style={td}>{c.where}</td>
            <td style={td}><PriceSticker cents={c.priceCents} muted={c.status === "sold"} /></td>
            <td style={{ ...td, textAlign: "right" }}><DaysInStock days={c.days} /></td>
            <td style={td}><StatusChip status={c.status} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
