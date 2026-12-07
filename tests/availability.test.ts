import { beforeEach, describe, expect, it } from "vitest";
import type { DB } from "@/lib/db";
import { hold, recordSale, release } from "@/lib/availability";
import { addCard, memDb } from "./helpers";

let db: DB;
beforeEach(() => {
  db = memDb();
});

const eventsFor = (id: number) =>
  db.prepare("SELECT type, channel, message FROM events WHERE card_id = ? ORDER BY id").all(id) as {
    type: string; channel: string; message: string;
  }[];

describe("double-sale guard", () => {
  it("two simultaneous sales of one quantity-1 card produce one sale and one ALREADY_SOLD", async () => {
    const card = await addCard(db);
    const [pos, online] = await Promise.all([
      recordSale(card.id, "pos", "WV"),
      recordSale(card.id, "online"),
    ]);
    const results = [pos, online];
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const rejected = results.filter((r) => !r.ok);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].ok === false && rejected[0].code).toBe("ALREADY_SOLD");

    const after = db.prepare("SELECT status, available FROM cards WHERE id = ?").get(card.id);
    expect(after).toEqual({ status: "sold", available: 0 });

    const types = eventsFor(card.id).map((e) => e.type);
    expect(types.filter((t) => t === "sold")).toHaveLength(1);
    expect(types.filter((t) => t === "sale_rejected")).toHaveLength(1);
    expect(eventsFor(card.id).find((e) => e.type === "sale_rejected")!.message).toBe(
      `Sale rejected: ${card.sku} already sold.`,
    );
  });

  it("POS sale writes the feed line", async () => {
    const card = await addCard(db);
    await recordSale(card.id, "pos", "WV");
    expect(eventsFor(card.id).find((e) => e.type === "sold")!.message).toBe(
      `Sold at West Village POS: Mega Charizard X ex PSA 9 (${card.sku}). Online listing set to sold out.`,
    );
  });

  it("online sale opens a pull ticket", async () => {
    const card = await addCard(db, { name: "Mega Gengar ex", number: "230/193", language: "JP", location_id: "UWS", case_slot: "Case A, slot 3" });
    const r = await recordSale(card.id, "online");
    expect(r.ok && r.orderRef).toBe("#1047");
    const t = db.prepare("SELECT status, location_id FROM pull_tickets WHERE card_id = ?").get(card.id);
    expect(t).toEqual({ status: "open", location_id: "UWS" });
    expect(eventsFor(card.id).find((e) => e.type === "sold")!.message).toBe(
      `Online order #1047: Mega Gengar ex PSA 9 (${card.sku}). Pull from Upper West Side, Case A, slot 3.`,
    );
    expect(eventsFor(card.id).some((e) => e.type === "ticket_opened")).toBe(true);
  });

  it("hold then sale is rejected", async () => {
    const card = await addCard(db);
    await hold(card.id);
    const r = await recordSale(card.id, "pos", "WV");
    expect(r.ok).toBe(false);
    expect(db.prepare("SELECT status FROM cards WHERE id = ?").get(card.id)).toEqual({ status: "held" });
  });

  it("release then sale succeeds", async () => {
    const card = await addCard(db);
    await hold(card.id);
    await release(card.id);
    const r = await recordSale(card.id, "online");
    expect(r.ok).toBe(true);
  });

  it("invalid transitions throw", async () => {
    const card = await addCard(db);
    await expect(release(card.id)).rejects.toThrow();
    await recordSale(card.id, "pos", "WV");
    await expect(hold(card.id)).rejects.toThrow();
  });
});

describe("audit log", () => {
  it("rejects UPDATE and DELETE on events", async () => {
    await addCard(db);
    expect(() => db.prepare("UPDATE events SET message = 'x'").run()).toThrow(/append-only/);
    expect(() => db.prepare("DELETE FROM events").run()).toThrow(/append-only/);
  });
});
