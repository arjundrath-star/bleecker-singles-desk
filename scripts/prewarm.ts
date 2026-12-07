// Fills the caches the demo needs so recording never waits on the network:
// readings for the 4 photos, catalog searches, and fresh market prices.
import fs from "node:fs";
import path from "node:path";
import { closeDb, getDb } from "@/lib/db";
import { searchCatalog, getMarketQuote } from "@/lib/prices/tcgplayer";
import { readCard } from "@/lib/reader";
import { toCents } from "@/lib/pricing";
import type { CardRow } from "@/lib/ports";

const SCANS = path.join(process.cwd(), "demo", "assets", "scans");

async function main() {
  const files = fs.readdirSync(SCANS).filter((f) => f.endsWith(".jpg")).sort();
  for (const f of files) {
    const t0 = Date.now();
    const { reading, cached } = await readCard(fs.readFileSync(path.join(SCANS, f)));
    const match = reading.language === "EN" ? await searchCatalog(reading.name, reading.number) : null;
    console.log(`${f}: ${reading.name} ${reading.number} ${reading.language} ${reading.grader ?? "raw"} ${reading.grade ?? ""} cert ${reading.cert_number ?? "none"}, ${cached ? "cache" : `read in ${Date.now() - t0} ms`}, catalog ${match?.id ?? "no match"}`);
  }

  const db = getDb();
  const raw = db.prepare("SELECT * FROM cards WHERE status = 'listed' AND grader IS NULL AND catalog_id IS NOT NULL").all() as CardRow[];
  const ins = db.prepare("INSERT INTO price_comps (card_id, source, price_cents, observed_at, note) VALUES (?, 'tcgplayer_market', ?, ?, ?)");
  let live = 0;
  for (const c of raw) {
    const q = await getMarketQuote(c.catalog_id!, { attempts: 8 });
    if (!q) continue;
    if (q.live) live++;
    ins.run(c.id, toCents(q.market), q.fetchedAt, q.label);
  }
  console.log(`Market prices: ${live} of ${raw.length} fetched live, the rest from saved cache.`);
  closeDb();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
