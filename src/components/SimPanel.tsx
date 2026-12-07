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

  const shell: React.CSSProperties = { background: "#fff", color: "var(--text)", borderRadius: 16, border: "1px solid var(--border)", padding: 28, boxShadow: "var(--shadow-card)" };
  const tag = <span className="pill" style={{ border: "1px solid var(--border)", color: "var(--text-muted)", fontSize: 12, padding: "1px 8px" }}>Simulated</span>;

  return (
    <div style={{ background: "var(--canvas)", minHeight: "100vh", color: "var(--text)", padding: "40px 56px", display: "grid", gridTemplateColumns: "minmax(0, 600px) minmax(0, 480px)", gap: 40, alignItems: "start" }}>
      <section style={shell} aria-label="Point of sale">
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 4 }}>
          <span style={{ fontSize: 13, color: "var(--text-muted)" }}>Shopify POS</span>
          {tag}
        </div>
        <h1 style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.01em" }}>{posCard?.locationName ?? "West Village"}, register 1</h1>
        <label style={{ display: "block", marginTop: 14, fontSize: 13, color: "var(--text-muted)" }}>
          Line item
          <select
            value={posCard?.sku}
            onChange={(e) => { setPosCard(pick(e.target.value)); setPosResult(null); }}
            style={{ display: "block", width: "100%", marginTop: 4, fontSize: 15, padding: "8px 10px", border: "1px solid var(--border)", borderRadius: 10, background: "#fff" }}
          >
            {cards.map((c) => <option key={c.sku} value={c.sku}>{c.label} ({c.sku}){c.status !== "listed" ? `, ${c.status}` : ""}</option>)}
          </select>
        </label>
        {posCard && (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "64px 1fr auto", gap: 16, alignItems: "center", padding: "18px 0", borderBottom: "1px solid var(--border)", marginTop: 10 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={posCard.thumbUrl ?? ""} alt="" style={{ width: 64, height: 86, objectFit: "cover", borderRadius: 8, border: "1px solid var(--border)" }} />
              <div>
                <div style={{ fontWeight: 600, fontSize: 16 }}>{posCard.label}</div>
                <div style={{ fontSize: 13, color: "var(--text-muted)" }}>{posCard.sku}, qty 1</div>
              </div>
              <div className="num" style={{ fontSize: 16 }}>{money(posCard.priceCents)}</div>
            </div>
            <dl style={{ display: "grid", gridTemplateColumns: "1fr auto", rowGap: 6, padding: "14px 0", fontSize: 15, fontVariantNumeric: "tabular-nums" }}>
              <dt>Subtotal</dt><dd style={{ textAlign: "right" }}>{money(posCard.priceCents)}</dd>
              <dt>Sales tax 8.875%</dt><dd style={{ textAlign: "right" }}>{money(tax)}</dd>
              <dt style={{ fontWeight: 600, fontSize: 20 }}>Total</dt><dd style={{ fontWeight: 600, fontSize: 20, textAlign: "right" }}>{money(posCard.priceCents + tax)}</dd>
            </dl>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const j = await sale(posCard, "pos");
                setPosResult(j.ok ? { ok: true, text: `Charged ${money(posCard.priceCents + tax)}. ${posCard.sku} sold at ${posCard.locationName}.` } : { ok: false, text: j.message ?? "Sale rejected." });
              }}
              className="btn btn-primary" style={{ width: "100%", fontSize: 18, padding: "14px 0", borderRadius: 12 }}
            >
              Charge
            </button>
            {posResult && (
              <p role="status" style={{ marginTop: 12, fontSize: 15, fontWeight: 600, color: posResult.ok ? "#15803D" : "#B91C1C" }}>{posResult.text}</p>
            )}
          </>
        )}
      </section>

      <section style={shell} aria-label="Simulate online order">
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 4 }}>
          <span style={{ fontSize: 13, color: "var(--text-muted)" }}>Online store</span>
          {tag}
        </div>
        <h2 style={{ fontSize: 20, fontWeight: 600 }}>Simulate online order</h2>
        <label style={{ display: "block", marginTop: 14, fontSize: 13, color: "var(--text-muted)" }}>
          Card
          <select
            value={onlineCard?.sku}
            onChange={(e) => { setOnlineCard(pick(e.target.value)); setOnlineResult(null); }}
            style={{ display: "block", width: "100%", marginTop: 4, fontSize: 15, padding: "8px 10px", border: "1px solid var(--border)", borderRadius: 10, background: "#fff" }}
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
          className="btn" style={{ marginTop: 18, width: "100%", fontSize: 16, padding: "12px 0", borderRadius: 12 }}
        >
          Place order
        </button>
        {onlineResult && (
          <p role="status" style={{ marginTop: 12, fontSize: 15, fontWeight: 600, color: onlineResult.ok ? "#15803D" : "#B91C1C" }}>{onlineResult.text}</p>
        )}
      </section>
    </div>
  );
}
