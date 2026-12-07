import { Boxes, Clock, Ticket, TrendingUp } from "lucide-react";
import CardTable from "@/components/CardTable";
import EventFeed from "@/components/EventFeed";
import Nav from "@/components/Nav";
import SourceTag from "@/components/SourceTag";
import { getDb } from "@/lib/db";
import { listEvents } from "@/lib/events";
import { shellProps } from "@/lib/shell";
import { allCards, toCardView } from "@/lib/views";
import { computeWatch } from "@/lib/watch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Tone = "accent" | "critical" | "info" | "warning";
const TONES: Record<Tone, [string, string]> = {
  accent: ["var(--accent-soft)", "var(--accent-strong)"],
  critical: ["var(--critical-soft)", "#B91C1C"],
  info: ["var(--info-soft)", "#1D4ED8"],
  warning: ["var(--warning-soft)", "var(--warning)"],
};

function Stat({ label, value, sub, tone, Icon }: { label: string; value: number; sub: string; tone: Tone; Icon: typeof Boxes }) {
  const [bg, fg] = TONES[tone];
  return (
    <div className="card" style={{ padding: 20, display: "flex", gap: 14, alignItems: "flex-start", minWidth: 0 }}>
      <div style={{ width: 36, height: 36, borderRadius: 10, background: bg, color: fg, display: "grid", placeItems: "center", flex: "none" }}>
        <Icon size={18} strokeWidth={1.75} />
      </div>
      <div style={{ minWidth: 0 }}>
        <div className="muted" style={{ fontSize: 13, fontWeight: 500 }}>{label}</div>
        <div className="big-count" style={{ marginTop: 2 }}>{value}</div>
        <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>{sub}</div>
      </div>
    </div>
  );
}

const BUCKETS = [
  { label: "0 to 29 days", min: 0, max: 29, color: "var(--accent)" },
  { label: "30 to 59 days", min: 30, max: 59, color: "#84B892" },
  { label: "60 to 89 days", min: 60, max: 89, color: "#D97706" },
  { label: "90+ days", min: 90, max: Infinity, color: "var(--critical)" },
];

function AgingChart({ days }: { days: number[] }) {
  const counts = BUCKETS.map((b) => days.filter((d) => d >= b.min && d <= b.max).length);
  const max = Math.max(1, ...counts);
  return (
    <section className="card card-pad" aria-label="Days in stock" style={{ padding: 20 }}>
      <h2 className="card-title" style={{ marginBottom: 14 }}>Days in stock</h2>
      <div style={{ display: "grid", gap: 10 }}>
        {BUCKETS.map((b, i) => (
          <div key={b.label} style={{ display: "grid", gridTemplateColumns: "96px 1fr 28px", alignItems: "center", gap: 10, fontSize: 13 }}>
            <span className="muted">{b.label}</span>
            <svg width="100%" height="10" aria-hidden>
              <rect x="0" y="0" width="100%" height="10" rx="5" fill="#F1F2F4" />
              <rect x="0" y="0" width={`${(counts[i] / max) * 100}%`} height="10" rx="5" fill={b.color} />
            </svg>
            <span className="num right" style={{ fontSize: 13 }}>{counts[i]}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export default async function InventoryPage() {
  const shell = await shellProps();
  const db = getDb();
  const cards = allCards(db).map((c) => toCardView(c));
  const listed = cards.filter((c) => c.status === "listed");
  const avgDays = listed.length ? Math.round(listed.reduce((s, c) => s + c.days, 0) / listed.length) : 0;
  const watch = computeWatch(db);
  const moved = watch.filter((w) => w.marketMoved).length;
  const over90 = listed.filter((c) => c.days >= 90).length;
  const stores = new Set(listed.map((c) => c.locationId)).size;

  return (
    <Nav active="inventory" title="Inventory" {...shell}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 20, marginBottom: 8 }}>
        <Stat Icon={Boxes} tone="accent" label="Listed online" value={listed.length} sub={`across ${stores} store${stores === 1 ? "" : "s"}`} />
        <Stat Icon={Ticket} tone="critical" label="Pull tickets open" value={shell.openTickets} sub={shell.openTickets ? "pull these first" : "nothing to pull"} />
        <Stat Icon={TrendingUp} tone="info" label="Need price review" value={watch.length} sub={`${moved} market moved`} />
        <Stat Icon={Clock} tone="warning" label="Average days in stock" value={avgDays} sub={`${over90} over 90 days`} />
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}><SourceTag kind="Demo data" /></div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 7fr) minmax(300px, 3fr)", gap: 20, alignItems: "start" }}>
        <div className="card" style={{ overflow: "hidden" }}>
          <CardTable initial={cards} store={shell.store} reviewIds={watch.map((w) => w.card.id)} />
        </div>
        <div style={{ display: "grid", gap: 20, position: "sticky", top: 20 }}>
          <AgingChart days={listed.map((c) => c.days)} />
          <EventFeed initial={listEvents(db, 0, 40)} />
        </div>
      </div>
    </Nav>
  );
}
