// Serializable views of DB rows for pages and API responses.
import { LOCATION_NAMES, type DB } from "./db";
import { cardLabel } from "./ids";
import type { CardRow } from "./ports";
import { daysInStock } from "./watch";

export type CardView = {
  id: number;
  sku: string;
  name: string;
  number: string;
  setName: string;
  language: "EN" | "JP";
  grade: string | null; // "PSA 9" or null for raw
  certNumber: string | null;
  label: string;
  locationId: string;
  locationName: string;
  caseSlot: string | null;
  where: string;
  priceCents: number;
  days: number;
  status: "listed" | "held" | "sold";
  available: boolean;
  soldChannel: "pos" | "online" | null;
  soldAt: string | null;
  imageUrl: string | null;
  thumbUrl: string | null;
  handle: string | null;
  listedAt: string;
};

export function photoUrl(card: Pick<CardRow, "id" | "photo_path" | "catalog_image_url">, w?: number): string | null {
  if (card.photo_path) return `/api/photos/card-${card.id}${w ? `?w=${w}` : ""}`;
  return card.catalog_image_url;
}

export function toCardView(c: CardRow, today = new Date()): CardView {
  const loc = LOCATION_NAMES[c.location_id];
  return {
    id: c.id, sku: c.sku, name: c.name, number: c.number, setName: c.set_name, language: c.language,
    grade: c.grader ? `${c.grader} ${c.grade}` : null, certNumber: c.cert_number, label: cardLabel(c),
    locationId: c.location_id, locationName: loc, caseSlot: c.case_slot,
    where: `${c.location_id}, ${c.case_slot ?? "no slot"}`,
    priceCents: c.list_price_cents, days: daysInStock(c.listed_at, today), status: c.status,
    available: c.available === 1, soldChannel: c.sold_channel, soldAt: c.sold_at,
    imageUrl: photoUrl(c, 900), thumbUrl: c.photo_path ? photoUrl(c, 140) : c.catalog_image_url?.replace("_hires", "") ?? null,
    handle: c.shopify_handle, listedAt: c.listed_at,
  };
}

export function allCards(db: DB): CardRow[] {
  return db.prepare("SELECT * FROM cards ORDER BY listed_at DESC, id DESC").all() as CardRow[];
}

export type TicketView = {
  id: number;
  orderRef: string;
  status: "open" | "pulled";
  createdAt: string;
  card: CardView;
};

export function openTickets(db: DB): TicketView[] {
  const rows = db
    .prepare("SELECT t.id, t.order_ref, t.status, t.created_at, t.card_id FROM pull_tickets t WHERE t.status = 'open' ORDER BY t.id DESC")
    .all() as { id: number; order_ref: string; status: "open"; created_at: string; card_id: number }[];
  return rows.map((r) => ({
    id: r.id, orderRef: r.order_ref, status: r.status, createdAt: r.created_at,
    card: toCardView(db.prepare("SELECT * FROM cards WHERE id = ?").get(r.card_id) as CardRow),
  }));
}

export type Stats = { listed: number; openTickets: number; needReview: number; avgDays: number };
