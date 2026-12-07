"use client";
import { useState } from "react";
import { Check, Lock } from "lucide-react";
import { money } from "@/lib/ids";
import type { Role } from "@/lib/ports";
import type { CardView } from "@/lib/views";
import DaysInStock from "./DaysInStock";
import Price from "./Price";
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

function pct(x: number): string {
  const v = Math.round(x * 1000) / 10;
  return `${v > 0 ? "+" : ""}${v}%`;
}

function Row({ it, role }: { it: WatchItem; role: Role }) {
  const [state, setState] = useState<{ kind: "idle" | "approved" | "skipped" | "error"; text?: string }>({ kind: "idle" });
  const blocked = it.needsManager && role === "staff";
  const c = it.card;
  const up = it.changePct > 0;
  return (
    <tr data-sku={c.sku} style={{ opacity: state.kind === "skipped" ? 0.5 : 1 }}>
      <td style={{ height: 76 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={c.thumbUrl ?? ""} alt="" style={{ width: 40, height: 56, objectFit: "cover", borderRadius: 6, border: "1px solid var(--border)", flex: "none" }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={c.label}>{c.label}</div>
            <div className="muted" style={{ fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.sku} · {c.locationName}</div>
          </div>
        </div>
      </td>
      <td className="right"><DaysInStock days={it.days} /></td>
      <td className="right"><Price cents={state.kind === "approved" ? it.suggestedCents : it.listCents} muted={state.kind !== "approved"} /></td>
      <td className="right" data-col="suggested"><Price cents={it.suggestedCents} /></td>
      <td>
        <span className="pill num" style={{ background: up ? "var(--success-soft)" : "var(--warning-soft)", color: up ? "#15803D" : "var(--warning)", fontWeight: 600 }}>{pct(it.changePct)}</span>
      </td>
      <td style={{ padding: "10px 16px", fontSize: 13.5, lineHeight: 1.45 }}>
        <div>{it.explanation}</div>
        <div style={{ marginTop: 4 }}><SourceTag kind={it.sourceLabel} /></div>
      </td>
      <td style={{ padding: "10px 16px" }}>
        {state.kind === "approved" ? (
          <div role="status" style={{ display: "flex", gap: 6, alignItems: "center", color: "#15803D", fontWeight: 600, fontSize: 13.5 }}>
            <Check size={16} strokeWidth={2} />Price approved: {money(it.listCents)} to {money(it.suggestedCents)}
          </div>
        ) : state.kind === "skipped" ? (
          <span className="muted" style={{ fontSize: 13.5 }}>Skipped</span>
        ) : blocked ? (
          <div style={{ display: "flex", gap: 8, alignItems: "flex-start", color: "var(--warning)", fontSize: 13.5, fontWeight: 500 }}>
            <Lock size={16} strokeWidth={1.75} style={{ flex: "none", marginTop: 2 }} />
            <span>{MANAGER_MESSAGE}</span>
          </div>
        ) : (
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={async () => {
                const r = await fetch("/api/reprice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cardId: c.id }) });
                const j = await r.json();
                setState(j.ok ? { kind: "approved" } : { kind: "error", text: j.message });
              }}
            >
              Approve price
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setState({ kind: "skipped" })}>Skip</button>
          </div>
        )}
        {state.kind === "error" && <div style={{ color: "var(--critical)", fontSize: 13, marginTop: 6 }}>{state.text}</div>}
      </td>
    </tr>
  );
}

export default function WatchList({ items, role }: { items: WatchItem[]; role: Role }) {
  const moved = items.filter((i) => i.marketMoved);
  const aging = items.filter((i) => !i.marketMoved);
  const [tab, setTab] = useState<"moved" | "aging">(moved.length ? "moved" : "aging");
  if (items.length === 0) return <div className="card" style={{ padding: 28, color: "var(--text-muted)" }}>Nothing needs a price review.</div>;
  const list = tab === "moved" ? moved : aging;
  return (
    <div className="card" style={{ overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16, padding: "14px 16px", borderBottom: "1px solid var(--border)" }}>
        <div className="tabs" role="tablist" aria-label="Watch lists">
          <button type="button" role="tab" className="tab" aria-selected={tab === "moved"} onClick={() => setTab("moved")}>Market moved <span className="num" style={{ opacity: 0.7 }}>{moved.length}</span></button>
          <button type="button" role="tab" className="tab" aria-selected={tab === "aging"} onClick={() => setTab("aging")}>Aging <span className="num" style={{ opacity: 0.7 }}>{aging.length}</span></button>
        </div>
        <span className="muted" style={{ fontSize: 13 }}>
          {tab === "moved" ? "Suggested price differs from the list price by 10% or more." : "In stock 30 days or more. Oldest first."}
        </span>
      </div>
      <table className="data-table" style={{ tableLayout: "fixed" }}>
        <thead>
          <tr>
            <th>Card</th>
            <th className="right" style={{ width: 64 }}>Days</th>
            <th className="right" style={{ width: 92 }}>Current</th>
            <th className="right" style={{ width: 100 }}>Suggested</th>
            <th style={{ width: 96 }}>Change</th>
            <th style={{ width: "34%" }}>Reason</th>
            <th style={{ width: 236 }}>Action</th>
          </tr>
        </thead>
        <tbody>
          {list.map((it) => <Row key={it.card.id} it={it} role={role} />)}
        </tbody>
      </table>
    </div>
  );
}
