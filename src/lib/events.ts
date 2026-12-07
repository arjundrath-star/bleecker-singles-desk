import type { DB } from "./db";

export type EventType =
  | "listed" | "sold" | "sale_rejected" | "held" | "released"
  | "reprice_approved" | "ticket_opened" | "ticket_pulled" | "system";

export type EventRow = {
  id: number;
  card_id: number | null;
  type: string;
  channel: "pos" | "online" | "desk" | "system";
  location_id: string | null;
  message: string;
  created_at: string;
};

export function logEvent(
  db: DB,
  e: Omit<EventRow, "id" | "created_at"> & { created_at?: string },
): number {
  const r = db
    .prepare(
      "INSERT INTO events (card_id, type, channel, location_id, message, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(e.card_id, e.type, e.channel, e.location_id, e.message, e.created_at ?? new Date().toISOString());
  return Number(r.lastInsertRowid);
}

/** Newest first. With `after`, only events with a larger id. */
export function listEvents(db: DB, after = 0, limit = 40): EventRow[] {
  return db
    .prepare("SELECT * FROM events WHERE id > ? ORDER BY created_at DESC, id DESC LIMIT ?")
    .all(after, limit) as EventRow[];
}
