// Price watch: which listed cards need a human to look at their price.
import { getDb, type DB } from "./db";
import { logEvent } from "./events";
import { cardLabel, money } from "./ids";
import type { CardRow, Role, ShopifyGateway } from "./ports";
import { suggestFromComps, suggestFromMarket, toCents } from "./pricing";
import { getGateway } from "./shopify";

const DAY_MS = 86_400_000;
export const MOVE_THRESHOLD = 0.1;
export const MANAGER_THRESHOLD = 0.15;
export const MANAGER_MESSAGE = "Manager approval needed for changes of 15% or more.";

export type Suggestion = {
  suggestedCents: number;
  explanation: string;
  source: "tcgplayer_market" | "ebay_sold_sample";
  sourceLabel: string; // Live | Sample data ...
  observedAt: string;
};

export type WatchRow = {
  card: CardRow;
  days: number;
  listCents: number;
  suggestedCents: number;
  changePct: number;
  explanation: string;
  sourceLabel: string;
  marketMoved: boolean;
  aging: 30 | 60 | 90 | null;
  needsManager: boolean;
};

export function daysInStock(listedAt: string, today: Date): number {
  return Math.max(0, Math.floor((today.getTime() - new Date(listedAt).getTime()) / DAY_MS));
}

export function agingBucket(days: number): 30 | 60 | 90 | null {
  return days >= 90 ? 90 : days >= 60 ? 60 : days >= 30 ? 30 : null;
}

type CompRow = { source: string; price_cents: number; observed_at: string; note: string | null };

/** Current suggested price from the comps we hold for this card. */
export function suggestionFor(db: DB, card: CardRow, today: Date): Suggestion | null {
  const rows = db
    .prepare("SELECT source, price_cents, observed_at, note FROM price_comps WHERE card_id = ? ORDER BY observed_at DESC, id DESC")
    .all(card.id) as CompRow[];
  const ebay = rows.filter((r) => r.source === "ebay_sold_sample");
  const market = rows.find((r) => r.source === "tcgplayer_market");

  if (card.grader || !market) {
    if (ebay.length === 0) return null;
    const s = suggestFromComps(
      ebay.map((r) => ({ price: r.price_cents / 100, sold_at: r.observed_at.slice(0, 10) })),
      today,
      card.grader ? "sold slabs" : "sold copies",
    );
    if (!s) return null;
    return {
      suggestedCents: toCents(s.suggested), explanation: s.explanation,
      source: "ebay_sold_sample", sourceLabel: "Sample data", observedAt: ebay[0].observed_at,
    };
  }
  const s = suggestFromMarket(market.price_cents / 100);
  return {
    suggestedCents: toCents(s.suggested), explanation: s.explanation,
    source: "tcgplayer_market", sourceLabel: market.note ?? "Live", observedAt: market.observed_at,
  };
}

function recentlyRepriced(db: DB, cardId: number, today: Date): boolean {
  const r = db
    .prepare("SELECT created_at FROM price_changes WHERE card_id = ? ORDER BY created_at DESC LIMIT 1")
    .get(cardId) as { created_at: string } | undefined;
  return !!r && today.getTime() - new Date(r.created_at).getTime() < 30 * DAY_MS;
}

export function buildRow(db: DB, card: CardRow, today: Date): WatchRow | null {
  const s = suggestionFor(db, card, today);
  if (!s) return null;
  const days = daysInStock(card.listed_at, today);
  const changePct = (s.suggestedCents - card.list_price_cents) / card.list_price_cents;
  const marketMoved = Math.abs(changePct) >= MOVE_THRESHOLD;
  // A price a human approved in the last 30 days counts as reviewed for aging.
  const aging = recentlyRepriced(db, card.id, today) ? null : agingBucket(days);
  return {
    card, days, listCents: card.list_price_cents, suggestedCents: s.suggestedCents, changePct,
    explanation: s.explanation, sourceLabel: s.sourceLabel, marketMoved, aging,
    needsManager: Math.abs(changePct) >= MANAGER_THRESHOLD,
  };
}

/** Flagged rows, market moved first by size of move, then oldest first. */
export function computeWatch(db: DB = getDb(), today = new Date()): WatchRow[] {
  const cards = db.prepare("SELECT * FROM cards WHERE status = 'listed'").all() as CardRow[];
  const rows = cards
    .map((c) => buildRow(db, c, today))
    .filter((r): r is WatchRow => !!r && (r.marketMoved || r.aging !== null));
  return rows.sort((a, b) => {
    if (a.marketMoved !== b.marketMoved) return a.marketMoved ? -1 : 1;
    if (a.marketMoved) return Math.abs(b.changePct) - Math.abs(a.changePct) || b.days - a.days;
    return b.days - a.days;
  });
}

export type ApproveResult =
  | { ok: true; oldCents: number; newCents: number; message: string }
  | { ok: false; code: "MANAGER_REQUIRED" | "NOT_FOUND" | "NO_SUGGESTION"; message: string };

export async function approveReprice(
  cardId: number,
  role: Role,
  deps: { db?: DB; gateway?: ShopifyGateway; today?: Date } = {},
): Promise<ApproveResult> {
  const db = deps.db ?? getDb();
  const today = deps.today ?? new Date();
  const card = db.prepare("SELECT * FROM cards WHERE id = ? AND status = 'listed'").get(cardId) as CardRow | undefined;
  if (!card) return { ok: false, code: "NOT_FOUND", message: "Card is not listed." };
  const s = suggestionFor(db, card, today);
  if (!s) return { ok: false, code: "NO_SUGGESTION", message: "No price data for this card." };
  const changePct = (s.suggestedCents - card.list_price_cents) / card.list_price_cents;
  if (Math.abs(changePct) >= MANAGER_THRESHOLD && role !== "manager") {
    return { ok: false, code: "MANAGER_REQUIRED", message: MANAGER_MESSAGE };
  }
  const message = `Price approved: ${cardLabel(card)} (${card.sku}), ${money(card.list_price_cents)} to ${money(s.suggestedCents)}. Approved by ${role}.`;
  db.transaction(() => {
    db.prepare("UPDATE cards SET list_price_cents = ? WHERE id = ?").run(s.suggestedCents, card.id);
    db.prepare(
      "INSERT INTO price_changes (card_id, old_cents, new_cents, reason, approved_by_role, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).run(card.id, card.list_price_cents, s.suggestedCents, s.explanation, role, new Date().toISOString());
    logEvent(db, { card_id: card.id, type: "reprice_approved", channel: "desk", location_id: card.location_id, message });
  }).immediate();
  const gw = deps.gateway ?? getGateway();
  try {
    await gw.updatePrice({ ...card, list_price_cents: s.suggestedCents }, s.suggestedCents);
  } catch (err) {
    logEvent(db, {
      card_id: card.id, type: "system", channel: "system", location_id: card.location_id,
      message: `Shopify price update failed for ${card.sku}: ${(err as Error).message}`,
    });
  }
  return { ok: true, oldCents: card.list_price_cents, newCents: s.suggestedCents, message };
}
