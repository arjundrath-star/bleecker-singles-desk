"use client";
import { useState } from "react";
import { money } from "@/lib/ids";
import type { Role } from "@/lib/ports";
import type { CardView } from "@/lib/views";
import DaysInStock from "./DaysInStock";
import PriceSticker from "./PriceSticker";
import SourceTag from "./SourceTag";

export type WatchItem = {
  card: CardView;
  days: number;
  listCents: number;
  suggestedCents: number;
  changePct: number;
  explanation: string;
  sourceLabel: string;
  marketMoved: boolean;
  aging: 30 | 60 | 90 | null;
  needsManager: boolean;
};

const MANAGER_MESSAGE = "Manager approval needed for changes of 15% or more.";

function Lock() {
  return (
    <svg width="20" height="20" style={{ flexShrink: 0, marginTop: 2 }} viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.2">
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function pct(x: number): string {
  const v = Math.round(x * 1000) / 10;
  return `${v > 0 ? "+" : ""}${v}%`;
}

function Row({ it, role }: { it: WatchItem; role: Role }) {
  const [state, setState] = useState<{ kind: "idle" | "approved" | "skipped" | "error"; text?: string }>({ kind: "idle" });
  const blocked = it.needsManager && role === "staff";
  const c = it.card;
  const done = state.kind === "approved" || state.kind === "skipped";
  return (
    <div
      className="panel"
      data-sku={c.sku}
      style={{ display: "grid", gridTemplateColumns: "60px minmax(260px, 1.3fr) 80px 120px 130px 90px minmax(300px, 2fr) 260px", gap: 20, alignItems: "center", padding: "14px 18px", opacity: state.kind === "skipped" ? 0.5 : 1 }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={c.thumbUrl ?? ""} alt="" style={{ width: 60, height: 82, objectFit: "cover", borderRadius: 4 }} />
      <div>
        <div style={{ fontWeight: 700 }}>{c.label}</div>
        <div style={{ color: "var(--muted)", fontSize: 15 }}>
          <span className="condensed" style={{ fontSize: 16 }}>{c.sku}</span>, {c.where}
        </div>
      </div>
      <div>
        <DaysInStock days={it.days} size={22} />
        <div style={{ color: "var(--muted)", fontSize: 15 }}>days</div>
      </div>
      <div>
        <PriceSticker cents={state.kind === "approved" ? it.suggestedCents : it.listCents} muted />
        <div style={{ color: "var(--muted)", fontSize: 15, marginTop: 4 }}>Current</div>
      </div>
      <div>
        <PriceSticker cents={it.suggestedCents} />
        <div style={{ color: "var(--muted)", fontSize: 15, marginTop: 4 }}>Suggested</div>
      </div>
      <div className="condensed" style={{ fontSize: 22, color: Math.abs(it.changePct) >= 0.1 ? "var(--orange)" : "var(--ink)" }}>
        {pct(it.changePct)}
      </div>
      <div style={{ fontSize: 16 }}>
        <div>{it.explanation}</div>
        <div style={{ marginTop: 4 }}><SourceTag kind={it.sourceLabel} /></div>
      </div>
      <div>
        {state.kind === "approved" ? (
          <div role="status" style={{ color: "var(--green)", fontWeight: 700, fontSize: 17 }}>
            Price approved: {money(it.listCents)} to {money(it.suggestedCents)}
          </div>
        ) : state.kind === "skipped" ? (
          <div style={{ color: "var(--muted)", fontWeight: 600 }}>Skipped</div>
        ) : blocked ? (
          <div style={{ display: "flex", gap: 8, alignItems: "flex-start", color: "var(--amber)", fontSize: 16, fontWeight: 600 }}>
            <Lock />
            <span>{MANAGER_MESSAGE}</span>
          </div>
        ) : (
          <div style={{ display: "flex", gap: 10 }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={done}
              onClick={async () => {
                const r = await fetch("/api/reprice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cardId: c.id }) });
                const j = await r.json();
                setState(j.ok ? { kind: "approved" } : { kind: "error", text: j.message });
              }}
            >
              Approve price
            </button>
            <button type="button" className="btn" onClick={() => setState({ kind: "skipped" })}>Skip</button>
          </div>
        )}
        {state.kind === "error" && <div style={{ color: "var(--red)", fontSize: 16, marginTop: 6 }}>{state.text}</div>}
      </div>
    </div>
  );
}

export default function WatchList({ items, role }: { items: WatchItem[]; role: Role }) {
  const moved = items.filter((i) => i.marketMoved);
  const aging = items.filter((i) => !i.marketMoved);
  const group = (title: string, sub: string, list: WatchItem[]) => (
    <section style={{ marginBottom: 32 }}>
      <h2 style={{ fontSize: 24, fontWeight: 700 }}>{title} <span className="condensed" style={{ color: "var(--muted)", fontSize: 24 }}>{list.length}</span></h2>
      <p style={{ color: "var(--muted)", fontSize: 16, marginBottom: 12 }}>{sub}</p>
      <div style={{ display: "grid", gap: 10 }}>
        {list.map((it) => <Row key={it.card.id} it={it} role={role} />)}
      </div>
    </section>
  );
  if (items.length === 0) return <div className="panel" style={{ padding: 28, color: "var(--muted)" }}>Nothing needs a price review.</div>;
  return (
    <>
      {group("Market moved", "Suggested price differs from the list price by 10% or more.", moved)}
      {group("Aging", "In stock 30 days or more. Oldest first.", aging)}
    </>
  );
}
