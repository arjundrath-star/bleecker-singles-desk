import { beforeEach, describe, expect, it } from "vitest";
import type { DB } from "@/lib/db";
import { approveReprice, computeWatch, MANAGER_MESSAGE } from "@/lib/watch";
import { addCard, memDb } from "./helpers";

const today = new Date("2026-12-07T12:00:00Z");
const ago = (n: number) => new Date(today.getTime() - n * 86_400_000).toISOString();
const market = (dollars: number) => [{ source: "tcgplayer_market", price_cents: Math.round(dollars * 100), observed_at: ago(0), note: "Live" }];

let db: DB;
beforeEach(() => {
  db = memDb();
});

async function raw(name: string, listDollars: number, marketDollars: number, days: number) {
  return addCard(db, { name, grader: null, grade: null, number: "1", list_price_cents: listDollars * 100, listed_at: ago(days), acquired_at: ago(days) }, market(marketDollars));
}

describe("computeWatch", () => {
  it("flags market moves and aging, sorted moves first then by days", async () => {
    await raw("Fresh flat", 90, 86.29, 5); // suggested 90, 0% change, 5 days: not flagged
    await raw("Old flat", 99, 86.29, 94); // suggested 90, -9%: aging 90 only
    await raw("Mid age", 90, 86.29, 45); // aging 30
    await raw("Big move", 100, 200, 3); // +110%
    await raw("Small move", 100, 115, 70); // suggested 120, +20%, also aging 60

    const rows = computeWatch(db, today);
    expect(rows.map((r) => r.card.name)).toEqual(["Big move", "Small move", "Old flat", "Mid age"]);
    const small = rows.find((r) => r.card.name === "Small move")!;
    expect(small.marketMoved).toBe(true);
    expect(small.aging).toBe(60);
    const old = rows.find((r) => r.card.name === "Old flat")!;
    expect(old.marketMoved).toBe(false);
    expect(old.aging).toBe(90);
    expect(old.explanation).toBe("TCGplayer market: $86.29. Store markup 5%. Rounded to $90.");
  });
});

describe("approveReprice", () => {
  it("staff can approve changes under 15%", async () => {
    const c = await raw("Emolga", 99, 86.29, 94);
    const r = await approveReprice(c.id, "staff", { today });
    expect(r.ok).toBe(true);
    expect(r.ok && r.message).toBe(`Price approved: Emolga 1 (${c.sku}), $99 to $90. Approved by staff.`);
    expect(db.prepare("SELECT list_price_cents FROM cards WHERE id = ?").get(c.id)).toEqual({ list_price_cents: 9000 });
    expect(db.prepare("SELECT approved_by_role FROM price_changes WHERE card_id = ?").get(c.id)).toEqual({ approved_by_role: "staff" });
    expect(computeWatch(db, today).find((x) => x.card.id === c.id)).toBeUndefined();
  });

  it("staff is blocked at 15% or more, manager is allowed", async () => {
    const c = await raw("Sylveon ex", 520, 418.48, 10); // suggested 440, -15.4%
    const blocked = await approveReprice(c.id, "staff", { today });
    expect(blocked).toEqual({ ok: false, code: "MANAGER_REQUIRED", message: MANAGER_MESSAGE });
    expect(db.prepare("SELECT list_price_cents FROM cards WHERE id = ?").get(c.id)).toEqual({ list_price_cents: 52000 });
    const ok = await approveReprice(c.id, "manager", { today });
    expect(ok.ok).toBe(true);
    expect(db.prepare("SELECT list_price_cents FROM cards WHERE id = ?").get(c.id)).toEqual({ list_price_cents: 44000 });
  });
});
