"use client";
import { useMemo, useState } from "react";
import { money } from "@/lib/ids";
import type { CardView } from "@/lib/views";

const TAX = 0.08875; // New York City sales tax

type Result = { ok: boolean; text: string } | null;

export default function SimPanel({ cards, posSku, onlineSku }: { cards: CardView[]; posSku: string | null; onlineSku: string | null }) {
  const listed = cards.filter((c) => c.status === "listed");
  const pick = (sku: string | null) => cards.find((c) => c.sku === sku) ?? listed[0];
  const [posCard, setPosCard] = useState<CardView | undefined>(pick(posSku));
  const [onlineCard, setOnlineCard] = useState<CardView | undefined>(pick(onlineSku));
  const [posResult, setPosResult] = useState<Result>(null);
  const [onlineResult, setOnlineResult] = useState<Result>(null);
  const [busy, setBusy] = useState(false);

  const tax = useMemo(() => Math.round((posCard?.priceCents ?? 0) * TAX), [posCard]);

  async function sale(card: CardView, channel: "pos" | "online") {
    setBusy(true);
    const r = await fetch("/api/sale", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardId: card.id, channel, locationId: channel === "pos" ? card.locationId : undefined }),
    });
    const j = await r.json();
    setBusy(false);
    return j as { ok: boolean; message?: string; orderRef?: string };
  }

  const shell: React.CSSProperties = { background: "#fff", color: "#1c1d26", borderRadius: 10, border: "1px solid #d9dbe4", padding: 28 };
  const tag = <span style={{ fontSize: 15, fontWeight: 600, border: "1px solid #8a8ca3", color: "#4a4c63", borderRadius: 6, padding: "1px 8px" }}>Simulated</span>;

  return (
    <div style={{ background: "#ECEEF3", minHeight: "100vh", color: "#1c1d26", padding: "40px 56px", display: "grid", gridTemplateColumns: "640px 560px", gap: 40, alignItems: "start" }}>
      <section style={shell} aria-label="Point of sale">
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 4 }}>
          <span style={{ fontSize: 15, color: "#5b5d72" }}>Shopify POS</span>
          {tag}
        </div>
        <h1 style={{ fontSize: 30, fontWeight: 700 }}>{posCard?.locationName ?? "West Village"}, register 1</h1>
        <label style={{ display: "block", marginTop: 14, fontSize: 15, color: "#5b5d72" }}>
          Line item
          <select
            value={posCard?.sku}
            onChange={(e) => { setPosCard(pick(e.target.value)); setPosResult(null); }}
            style={{ display: "block", width: "100%", marginTop: 4, fontSize: 17, padding: "8px 10px", border: "1px solid #c9cbd8", borderRadius: 6, background: "#fff" }}
          >
            {cards.map((c) => <option key={c.sku} value={c.sku}>{c.label} ({c.sku}){c.status !== "listed" ? `, ${c.status}` : ""}</option>)}
          </select>
        </label>
        {posCard && (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "64px 1fr auto", gap: 16, alignItems: "center", padding: "18px 0", borderBottom: "1px solid #e4e5ee", marginTop: 10 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={posCard.thumbUrl ?? ""} alt="" style={{ width: 64, height: 86, objectFit: "cover", borderRadius: 4 }} />
              <div>
                <div style={{ fontWeight: 700, fontSize: 19 }}>{posCard.label}</div>
                <div style={{ fontSize: 15, color: "#5b5d72" }}>{posCard.sku}, qty 1</div>
              </div>
              <div style={{ fontWeight: 700, fontSize: 19 }}>{money(posCard.priceCents)}</div>
            </div>
            <dl style={{ display: "grid", gridTemplateColumns: "1fr auto", rowGap: 6, padding: "14px 0", fontSize: 17 }}>
              <dt>Subtotal</dt><dd style={{ textAlign: "right" }}>{money(posCard.priceCents)}</dd>
              <dt>Sales tax 8.875%</dt><dd style={{ textAlign: "right" }}>{money(tax)}</dd>
              <dt style={{ fontWeight: 800, fontSize: 22 }}>Total</dt><dd style={{ fontWeight: 800, fontSize: 22, textAlign: "right" }}>{money(posCard.priceCents + tax)}</dd>
            </dl>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const j = await sale(posCard, "pos");
                setPosResult(j.ok ? { ok: true, text: `Charged ${money(posCard.priceCents + tax)}. ${posCard.sku} sold at ${posCard.locationName}.` } : { ok: false, text: j.message ?? "Sale rejected." });
              }}
              style={{ width: "100%", background: "#1f6f4a", color: "#fff", fontWeight: 700, fontSize: 22, padding: "16px 0", borderRadius: 8, cursor: "pointer" }}
            >
              Charge
            </button>
            {posResult && (
              <p role="status" style={{ marginTop: 12, fontSize: 18, fontWeight: 600, color: posResult.ok ? "#1f6f4a" : "#b3263a" }}>{posResult.text}</p>
            )}
          </>
        )}
      </section>

      <section style={shell} aria-label="Simulate online order">
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 4 }}>
          <span style={{ fontSize: 15, color: "#5b5d72" }}>Online store</span>
          {tag}
        </div>
        <h2 style={{ fontSize: 26, fontWeight: 700 }}>Simulate online order</h2>
        <label style={{ display: "block", marginTop: 14, fontSize: 15, color: "#5b5d72" }}>
          Card
          <select
            value={onlineCard?.sku}
            onChange={(e) => { setOnlineCard(pick(e.target.value)); setOnlineResult(null); }}
            style={{ display: "block", width: "100%", marginTop: 4, fontSize: 17, padding: "8px 10px", border: "1px solid #c9cbd8", borderRadius: 6, background: "#fff" }}
          >
            {cards.map((c) => <option key={c.sku} value={c.sku}>{c.label} ({c.sku}){c.status !== "listed" ? `, ${c.status}` : ""}</option>)}
          </select>
        </label>
        <button
          type="button"
          disabled={busy || !onlineCard}
          onClick={async () => {
            if (!onlineCard) return;
            const j = await sale(onlineCard, "online");
            setOnlineResult(j.ok ? { ok: true, text: `Order placed: ${j.orderRef}, ${onlineCard.label}.` } : { ok: false, text: j.message ?? "Order rejected." });
          }}
          style={{ marginTop: 18, width: "100%", background: "#1c1d26", color: "#fff", fontWeight: 700, fontSize: 20, padding: "14px 0", borderRadius: 8, cursor: "pointer" }}
        >
          Place order
        </button>
        {onlineResult && (
          <p role="status" style={{ marginTop: 12, fontSize: 18, fontWeight: 600, color: onlineResult.ok ? "#1f6f4a" : "#b3263a" }}>{onlineResult.text}</p>
        )}
      </section>
    </div>
  );
}
