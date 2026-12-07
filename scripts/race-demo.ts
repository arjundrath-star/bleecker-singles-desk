// Fires a POS sale and an online sale of the same quantity-1 card at the same
// moment, in a throwaway database, and prints who won.
import { listCard, recordSale } from "@/lib/availability";
import { openDb, setDb } from "@/lib/db";
import { setGateway } from "@/lib/shopify";
import { MockShopify } from "@/lib/shopify/mock";

async function main() {
  const db = openDb(":memory:");
  setDb(db);
  setGateway(new MockShopify());
  const now = new Date().toISOString();
  const card = await listCard({
    name: "Mega Charizard X ex", set_name: "MEP Black Star Promo", set_code: "MEP", number: "023", language: "EN",
    grader: "PSA", grade: "9", cert_number: "168056873", photo_path: null, catalog_image_url: null, catalog_id: null,
    location_id: "WV", case_slot: "Case B, slot 14", list_price_cents: 17000, cost_basis_cents: null,
    acquired_at: now, listed_at: now,
  });

  const t0 = performance.now();
  const [pos, online] = await Promise.all([recordSale(card.id, "pos", "WV"), recordSale(card.id, "online")]);
  const ms = (performance.now() - t0).toFixed(1);

  const row = (channel: string, r: Awaited<ReturnType<typeof recordSale>>) =>
    `| ${channel.padEnd(17)} | ${(r.ok ? "sold" : "rejected").padEnd(9)} | ${(r.ok ? "" : r.code).padEnd(13)} |`;
  console.log(`Card ${card.sku} (${card.name} PSA 9), quantity 1. Two sales fired together with Promise.all (${ms} ms).\n`);
  console.log("| Channel           | Result    | Code          |");
  console.log("|-------------------|-----------|---------------|");
  console.log(row("POS, West Village", pos));
  console.log(row("Online store", online));
  const final = db.prepare("SELECT status, available FROM cards WHERE id = ?").get(card.id) as { status: string; available: number };
  const events = db.prepare("SELECT type, message FROM events WHERE card_id = ? AND type IN ('sold','sale_rejected') ORDER BY id").all(card.id) as { type: string; message: string }[];
  console.log(`\nFinal state: status=${final.status}, available=${final.available}`);
  console.log("Audit log:");
  for (const e of events) console.log(`  ${e.type.padEnd(13)} ${e.message}`);
}

main();
