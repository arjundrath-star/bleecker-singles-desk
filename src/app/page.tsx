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

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div>
      <div className="big-count" style={{ color: tone ?? "var(--ink)" }}>{value}</div>
      <div style={{ color: "var(--muted)", fontSize: 16 }}>{label}</div>
    </div>
  );
}

export default async function InventoryPage() {
  const shell = await shellProps();
  const db = getDb();
  const cards = allCards(db).map((c) => toCardView(c));
  const listed = cards.filter((c) => c.status === "listed");
  const avgDays = listed.length ? Math.round(listed.reduce((s, c) => s + c.days, 0) / listed.length) : 0;
  const review = computeWatch(db).length;

  return (
    <Nav active="inventory" title="Singles" {...shell}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 48, marginBottom: 22 }}>
        <Stat label="Listed online" value={listed.length} />
        <Stat label="Pull tickets open" value={shell.openTickets} tone={shell.openTickets ? "var(--orange)" : undefined} />
        <Stat label="Need price review" value={review} />
        <Stat label="Avg days in stock" value={avgDays} />
        <div style={{ paddingBottom: 6 }}><SourceTag kind="Demo data" /></div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 420px", gap: 24, alignItems: "start" }}>
        <div className="panel" style={{ overflow: "hidden" }}>
          <CardTable initial={cards} store={shell.store} />
        </div>
        <EventFeed initial={listEvents(db, 0, 40)} />
      </div>
    </Nav>
  );
}
