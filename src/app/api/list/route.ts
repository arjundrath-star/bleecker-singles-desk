import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { listCard } from "@/lib/availability";
import { repoRoot } from "@/lib/db";
import { priceFor } from "@/lib/prices";
import { getCatalogCard } from "@/lib/prices/tcgplayer";
import { getGateway } from "@/lib/shopify";
import { toCardView } from "@/lib/views";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  sha: z.string().regex(/^[a-f0-9]{64}$/),
  fields: z.object({
    name: z.string().trim().min(1),
    set_name: z.string().trim(),
    number: z.string().trim().min(1),
    language: z.enum(["EN", "JP"]),
    grader: z.enum(["PSA", "BGS", "CGC"]).nullable(),
    grade: z.string().trim().nullable(),
    cert_number: z.string().trim().nullable(),
  }),
  catalogId: z.string().nullable(),
  priceCents: z.number().int().positive(),
  locationId: z.enum(["WV", "UWS"]),
  caseSlot: z.string().trim().min(1),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Check the fields and try again." }, { status: 400 });
  const b = parsed.data;
  const photoRel = path.join("data", "uploads", `${b.sha}.jpg`);
  if (!fs.existsSync(path.join(repoRoot(), photoRel))) return NextResponse.json({ ok: false, error: "Photo not found. Scan again." }, { status: 400 });

  const f = { ...b.fields, grade: b.fields.grader ? b.fields.grade || null : null, cert_number: b.fields.cert_number || null };
  const catalog = b.catalogId ? await getCatalogCard(b.catalogId) : null;
  const quote = await priceFor(f, catalog);
  const now = new Date().toISOString();
  try {
    const card = await listCard({
      ...f, set_code: catalog?.setCode ?? null, photo_path: photoRel,
      catalog_image_url: catalog?.imageLarge ?? null, catalog_id: catalog?.id ?? null,
      location_id: b.locationId, case_slot: b.caseSlot, list_price_cents: b.priceCents, cost_basis_cents: null,
      acquired_at: now, listed_at: now,
    }, { comps: quote?.compRows ?? [] });
    return NextResponse.json({ ok: true, card: toCardView(card), storefrontUrl: getGateway().storefrontUrl(card) });
  } catch (err) {
    const msg = String((err as Error).message);
    if (msg.includes("UNIQUE") && msg.includes("cert_number")) {
      return NextResponse.json({ ok: false, error: "This cert number is already in inventory." }, { status: 409 });
    }
    return NextResponse.json({ ok: false, error: "Couldn't list this card on Shopify. Try again." }, { status: 500 });
  }
}
