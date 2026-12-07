import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { repoRoot } from "@/lib/db";
import { findLabelBand } from "@/lib/label-band";
import { priceFor } from "@/lib/prices";
import { searchCatalog } from "@/lib/prices/tcgplayer";
import { preprocess, sha256 } from "@/lib/reader/cache";
import { readCard } from "@/lib/reader";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 150;

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const file = form?.get("photo");
  if (!(file instanceof File)) return NextResponse.json({ ok: false, error: "No photo" }, { status: 400 });
  const original = Buffer.from(await file.arrayBuffer());
  const sha = sha256(original);

  const uploads = path.join(repoRoot(), "data", "uploads");
  fs.mkdirSync(uploads, { recursive: true });
  const stored = path.join(uploads, `${sha}.jpg`);
  if (!fs.existsSync(stored)) fs.copyFileSync(await preprocess(original, sha), stored);
  const band = await findLabelBand(original).catch(() => null);
  const photoUrl = `/api/photos/${sha}?w=900`;

  let read;
  try {
    read = await readCard(original);
  } catch {
    return NextResponse.json({
      ok: false, sha, photoUrl, band,
      error: "Couldn't read this label. Retake the photo straight on, without glare, or enter the details.",
    });
  }
  const r = read.reading;
  // pokemontcg.io is an English catalog; Japanese cards are not looked up.
  const catalog = r.language === "EN" ? await searchCatalog(r.name, r.number) : null;
  const price = await priceFor(r, catalog);
  return NextResponse.json({
    ok: true, sha, photoUrl, band, reading: r, cached: read.cached, readerMs: read.ms,
    catalog: catalog ? { id: catalog.id, name: catalog.name, setName: catalog.setName, number: catalog.number, image: catalog.imageLarge } : null,
    price,
  });
}
