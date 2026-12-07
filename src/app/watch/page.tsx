import Nav from "@/components/Nav";
import WatchList, { type WatchItem } from "@/components/WatchList";
import { getDb } from "@/lib/db";
import { shellProps } from "@/lib/shell";
import { toCardView } from "@/lib/views";
import { computeWatch } from "@/lib/watch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function WatchPage() {
  const shell = await shellProps();
  const items: WatchItem[] = computeWatch(getDb())
    .filter((r) => shell.store === "ALL" || r.card.location_id === shell.store)
    .map((r) => ({
      card: toCardView(r.card), days: r.days, listCents: r.listCents, suggestedCents: r.suggestedCents,
      changePct: r.changePct, explanation: r.explanation, sourceLabel: r.sourceLabel,
      marketMoved: r.marketMoved, aging: r.aging, needsManager: r.needsManager,
    }));
  return (
    <Nav active="watch" title="Price watch" {...shell}>
      <p style={{ color: "var(--muted)", marginBottom: 20, maxWidth: 1000 }}>
        Cards in stock 30, 60 or 90+ days, or whose market moved 10% or more. Every reprice needs a person to approve it. Changes of 15% or more need a manager.
      </p>
      <WatchList items={items} role={shell.role} />
    </Nav>
  );
}
