import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import type { CardRow } from "@/lib/ports";
import { allCards, toCardView } from "@/lib/views";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const db = getDb();
  const handle = new URL(req.url).searchParams.get("handle");
  if (handle) {
    const c = db.prepare("SELECT * FROM cards WHERE shopify_handle = ?").get(handle) as CardRow | undefined;
    if (!c) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ card: toCardView(c) });
  }
  return NextResponse.json({ cards: allCards(db).map((c) => toCardView(c)) });
}
