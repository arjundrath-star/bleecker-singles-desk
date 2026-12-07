import SimPanel from "@/components/SimPanel";
import { getDb } from "@/lib/db";
import { allCards, toCardView } from "@/lib/views";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function SimPage({ searchParams }: { searchParams: Promise<{ sku?: string; online?: string }> }) {
  const sp = await searchParams;
  const cards = allCards(getDb()).map((c) => toCardView(c));
  return <SimPanel cards={cards} posSku={sp.sku ?? null} onlineSku={sp.online ?? null} />;
}
