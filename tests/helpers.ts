import { openDb, setDb, type DB } from "@/lib/db";
import { listCard, type NewCard } from "@/lib/availability";
import { setGateway } from "@/lib/shopify";
import { MockShopify } from "@/lib/shopify/mock";

export function memDb(): DB {
  const db = openDb(":memory:");
  setDb(db);
  setGateway(new MockShopify());
  return db;
}

export function baseCard(over: Partial<NewCard> = {}): NewCard {
  return {
    name: "Mega Charizard X ex", set_name: "MEP Black Star Promo", set_code: "MEP", number: "023",
    language: "EN", grader: "PSA", grade: "9", cert_number: null, photo_path: null,
    catalog_image_url: null, catalog_id: null, location_id: "WV", case_slot: "Case B, slot 14",
    list_price_cents: 17000, cost_basis_cents: 10000,
    acquired_at: "2026-12-01T12:00:00Z", listed_at: "2026-12-01T12:00:00Z",
    ...over,
  };
}

export async function addCard(db: DB, over: Partial<NewCard> = {}, comps: { source: string; price_cents: number; observed_at: string; note: string | null }[] = []) {
  return listCard(baseCard(over), { db, comps });
}
