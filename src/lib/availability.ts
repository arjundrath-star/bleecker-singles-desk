// Availability guard. One quantity-1 card, two sales channels, one winner.
import { getDb, LOCATION_NAMES, type DB } from "./db";
import { logEvent } from "./events";
import { cardLabel, handleFor, nextSku } from "./ids";
import type { CardRow, Channel, LocationId, ShopifyGateway } from "./ports";
import { getGateway } from "./shopify";

export type SaleResult =
  | { ok: true; cardId: number; sku: string; orderRef?: string; ticketId?: number }
  | { ok: false; code: "ALREADY_SOLD" | "ON_HOLD" | "NOT_FOUND"; sku?: string; message: string };

type Deps = { db?: DB; gateway?: ShopifyGateway; now?: () => string };

const iso = () => new Date().toISOString();

export function getCard(db: DB, id: number): CardRow | undefined {
  return db.prepare("SELECT * FROM cards WHERE id = ?").get(id) as CardRow | undefined;
}

function where(card: CardRow): string {
  return `${LOCATION_NAMES[card.location_id]}${card.case_slot ? ", " + card.case_slot : ""}`;
}

function nextOrderRef(db: DB): string {
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM pull_tickets").get() as { n: number };
  return "#" + (1047 + n);
}

/**
 * Record a sale from either channel. The conditional UPDATE inside one
 * BEGIN IMMEDIATE transaction is the whole guard: only one caller can flip
 * available from 1 to 0, every other caller sees changes === 0.
 */
export async function recordSale(
  cardId: number,
  channel: Channel,
  locationId?: LocationId,
  deps: Deps = {},
): Promise<SaleResult> {
  const db = deps.db ?? getDb();
  const now = deps.now ?? iso;

  const tx = db.transaction((): SaleResult => {
    const card = getCard(db, cardId);
    if (!card) return { ok: false, code: "NOT_FOUND", message: "Card not found." };
    const at = now();
    const res = db
      .prepare(
        "UPDATE cards SET status = 'sold', available = 0, sold_at = ?, sold_channel = ? WHERE id = ? AND available = 1",
      )
      .run(at, channel, cardId);

    if (res.changes === 0) {
      const onHold = card.status === "held";
      const message = onHold
        ? `Sale rejected: ${card.sku} is on hold.`
        : `Sale rejected: ${card.sku} already sold.`;
      logEvent(db, {
        card_id: card.id, type: "sale_rejected", channel,
        location_id: locationId ?? card.location_id, message, created_at: at,
      });
      return { ok: false, code: onHold ? "ON_HOLD" : "ALREADY_SOLD", sku: card.sku, message };
    }

    const label = `${cardLabel(card)} (${card.sku})`;
    if (channel === "pos") {
      const loc = locationId ?? card.location_id;
      logEvent(db, {
        card_id: card.id, type: "sold", channel, location_id: loc, created_at: at,
        message: `Sold at ${LOCATION_NAMES[loc]} POS: ${label}. Online listing set to sold out.`,
      });
      return { ok: true, cardId: card.id, sku: card.sku };
    }

    const orderRef = nextOrderRef(db);
    logEvent(db, {
      card_id: card.id, type: "sold", channel, location_id: card.location_id, created_at: at,
      message: `Online order ${orderRef}: ${label}. Pull from ${where(card)}.`,
    });
    const t = db
      .prepare(
        "INSERT INTO pull_tickets (card_id, order_ref, location_id, status, created_at) VALUES (?, ?, ?, 'open', ?)",
      )
      .run(card.id, orderRef, card.location_id, at);
    logEvent(db, {
      card_id: card.id, type: "ticket_opened", channel: "system", location_id: card.location_id, created_at: at,
      message: `Pull ticket opened for ${card.sku}: ${where(card)}, order ${orderRef}.`,
    });
    return { ok: true, cardId: card.id, sku: card.sku, orderRef, ticketId: Number(t.lastInsertRowid) };
  });

  const result = tx.immediate();
  if (result.ok) {
    const card = getCard(db, cardId)!;
    const gw = deps.gateway ?? getGateway();
    if (channel === "pos" && gw.recordPosSale) {
      const loc = locationId ?? card.location_id;
      try {
        const { orderName, corrected } = await gw.recordPosSale(card, loc);
        logEvent(db, {
          card_id: card.id, type: "system", channel: "pos", location_id: loc,
          message: `Simulated POS sale, created through the Shopify Admin API: order ${orderName} for ${card.sku}.` +
            (corrected ? " Shopify decremented the other store, so both levels were set to 0." : ""),
        });
      } catch (err) {
        logEvent(db, {
          card_id: card.id, type: "system", channel: "system", location_id: loc,
          message: `Shopify order failed for ${card.sku}: ${(err as Error).message}`,
        });
        await syncQuantity(db, gw, card, 0, "sold");
      }
    } else {
      await syncQuantity(db, gw, card, 0, "sold");
    }
  }
  return result;
}

async function syncQuantity(db: DB, gw: ShopifyGateway, card: CardRow, qty: 0 | 1, reason: string) {
  try {
    await gw.setQuantity(card, qty, reason);
  } catch (err) {
    logEvent(db, {
      card_id: card.id, type: "system", channel: "system", location_id: card.location_id,
      message: `Shopify quantity update failed for ${card.sku}: ${(err as Error).message}`,
    });
  }
}

export async function hold(cardId: number, deps: Deps = {}): Promise<CardRow> {
  const db = deps.db ?? getDb();
  const card = db.transaction(() => {
    const c = getCard(db, cardId);
    if (!c) throw new Error("Card not found");
    if (c.status !== "listed") throw new Error(`Cannot hold a card that is ${c.status}`);
    db.prepare("UPDATE cards SET status = 'held', available = 0 WHERE id = ?").run(cardId);
    logEvent(db, {
      card_id: c.id, type: "held", channel: "desk", location_id: c.location_id,
      message: `Held: ${cardLabel(c)} (${c.sku}) at ${where(c)}. Off sale on both channels.`,
    });
    return getCard(db, cardId)!;
  }).immediate();
  await syncQuantity(db, deps.gateway ?? getGateway(), card, 0, "hold");
  return card;
}

export async function release(cardId: number, deps: Deps = {}): Promise<CardRow> {
  const db = deps.db ?? getDb();
  const card = db.transaction(() => {
    const c = getCard(db, cardId);
    if (!c) throw new Error("Card not found");
    if (c.status !== "held") throw new Error(`Cannot release a card that is ${c.status}`);
    db.prepare("UPDATE cards SET status = 'listed', available = 1 WHERE id = ?").run(cardId);
    logEvent(db, {
      card_id: c.id, type: "released", channel: "desk", location_id: c.location_id,
      message: `Released: ${cardLabel(c)} (${c.sku}). Back on sale, qty 1.`,
    });
    return getCard(db, cardId)!;
  }).immediate();
  await syncQuantity(db, deps.gateway ?? getGateway(), card, 1, "release");
  return card;
}

export function markPulled(ticketId: number, deps: Deps = {}): boolean {
  const db = deps.db ?? getDb();
  return db.transaction(() => {
    const t = db.prepare("SELECT * FROM pull_tickets WHERE id = ?").get(ticketId) as
      | { id: number; card_id: number; order_ref: string; status: string }
      | undefined;
    if (!t) return false;
    const r = db
      .prepare("UPDATE pull_tickets SET status = 'pulled', pulled_at = ? WHERE id = ? AND status = 'open'")
      .run(iso(), ticketId);
    if (r.changes === 0) return false;
    const c = getCard(db, t.card_id)!;
    logEvent(db, {
      card_id: c.id, type: "ticket_pulled", channel: "desk", location_id: c.location_id,
      message: `Pulled: ${cardLabel(c)} (${c.sku}) from ${where(c)}. Order ${t.order_ref} ready to pack.`,
    });
    return true;
  }).immediate();
}

export type NewCard = Omit<
  CardRow,
  "id" | "sku" | "status" | "available" | "sold_at" | "sold_channel" |
  "shopify_product_id" | "shopify_variant_id" | "shopify_inventory_item_id" | "shopify_handle"
>;

/** Insert a card as listed, create the Shopify product, and log it. */
export async function listCard(
  input: NewCard,
  deps: Deps & { comps?: { source: string; price_cents: number; observed_at: string; note: string | null }[]; eventAt?: string } = {},
): Promise<CardRow> {
  const db = deps.db ?? getDb();
  const gw = deps.gateway ?? getGateway();
  const card = db.transaction(() => {
    const sku = nextSku(db);
    const r = db
      .prepare(
        `INSERT INTO cards (sku, name, set_name, set_code, number, language, grader, grade, cert_number,
          photo_path, catalog_image_url, catalog_id, location_id, case_slot, status, available,
          list_price_cents, cost_basis_cents, acquired_at, listed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'listed', 1, ?, ?, ?, ?)`,
      )
      .run(
        sku, input.name, input.set_name, input.set_code, input.number, input.language, input.grader,
        input.grade, input.cert_number, input.photo_path, input.catalog_image_url, input.catalog_id,
        input.location_id, input.case_slot, input.list_price_cents, input.cost_basis_cents,
        input.acquired_at, input.listed_at,
      );
    const id = Number(r.lastInsertRowid);
    const ins = db.prepare(
      "INSERT INTO price_comps (card_id, source, price_cents, observed_at, note) VALUES (?, ?, ?, ?, ?)",
    );
    for (const c of deps.comps ?? []) ins.run(id, c.source, c.price_cents, c.observed_at, c.note);
    return getCard(db, id)!;
  }).immediate();

  const ids = await gw.createSingle(card, card.list_price_cents, card.location_id);
  db.prepare(
    "UPDATE cards SET shopify_product_id = ?, shopify_variant_id = ?, shopify_inventory_item_id = ?, shopify_handle = ? WHERE id = ?",
  ).run(ids.productId, ids.variantId, ids.inventoryItemId, ids.handle || handleFor(card), card.id);
  const listed = getCard(db, card.id)!;
  logEvent(db, {
    card_id: listed.id, type: "listed", channel: "desk", location_id: listed.location_id,
    created_at: deps.eventAt,
    message: `Listed on Shopify: ${cardLabel(listed)} (${listed.sku}), qty 1, ${where(listed)}.`,
  });
  return listed;
}
