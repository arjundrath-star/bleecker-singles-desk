import { describe, expect, it } from "vitest";
import { ladder, median, suggestFromComps, suggestFromMarket, type Comp } from "@/lib/pricing";

const today = new Date("2026-12-07T12:00:00Z");
const daysAgo = (n: number) => new Date(today.getTime() - n * 86_400_000).toISOString().slice(0, 10);

describe("median", () => {
  it("odd count", () => expect(median([5, 1, 3])).toBe(3));
  it("even count", () => expect(median([4, 1, 3, 2])).toBe(2.5));
});

describe("ladder", () => {
  it("nearest $1 under $50", () => {
    expect(ladder(49.5)).toBe(50);
    expect(ladder(49.4)).toBe(49);
    expect(ladder(17.56)).toBe(18);
  });
  it("nearest $5 from $50 to under $500", () => {
    expect(ladder(50)).toBe(50);
    expect(ladder(52.4)).toBe(50);
    expect(ladder(499)).toBe(500);
    expect(ladder(432.6)).toBe(435);
  });
  it("nearest $10 from $500", () => {
    expect(ladder(500)).toBe(500);
    expect(ladder(504)).toBe(500);
    expect(ladder(1995)).toBe(2000);
  });
});

describe("suggestFromComps", () => {
  it("drops outliers outside 1.5 IQR", () => {
    const comps: Comp[] = [400, 405, 410, 412, 415, 420, 425, 2000].map((p, i) => ({ price: p, sold_at: daysAgo(i + 1) }));
    const s = suggestFromComps(comps, today)!;
    expect(s.dropped.map((c) => c.price)).toEqual([2000]);
    expect(s.used).toHaveLength(7);
    expect(s.median).toBe(412);
  });

  it("uses 30 days when at least 4 comps are in range", () => {
    const comps: Comp[] = [
      ...[100, 110, 120, 130].map((p, i) => ({ price: p, sold_at: daysAgo(i * 5 + 2) })),
      { price: 500, sold_at: daysAgo(40) },
    ];
    const s = suggestFromComps(comps, today)!;
    expect(s.windowDays).toBe(30);
    expect(s.used).toHaveLength(4);
  });

  it("falls back to 45 days when fewer than 4 comps are in the last 30", () => {
    const comps: Comp[] = [
      { price: 100, sold_at: daysAgo(3) },
      { price: 104, sold_at: daysAgo(10) },
      { price: 96, sold_at: daysAgo(35) },
      { price: 102, sold_at: daysAgo(44) },
      { price: 999, sold_at: daysAgo(60) },
    ];
    const s = suggestFromComps(comps, today)!;
    expect(s.windowDays).toBe(45);
    expect(s.used).toHaveLength(4);
    expect(s.median).toBe(101);
  });

  it("returns null with no comps in range", () => {
    expect(suggestFromComps([{ price: 10, sold_at: daysAgo(90) }], today)).toBeNull();
  });

  it("explanation string, slabs", () => {
    const comps: Comp[] = [380, 395, 405, 412, 420, 430, 440].map((p, i) => ({ price: p, sold_at: daysAgo(i * 3 + 1) }));
    const s = suggestFromComps(comps, today)!;
    expect(s.explanation).toBe(
      "Median of 7 sold slabs in the last 30 days: $412. Store markup 5%. Rounded to $435.",
    );
  });
});

describe("suggestFromMarket", () => {
  it("explanation string, TCGplayer market", () => {
    const s = suggestFromMarket(86.29);
    expect(s.suggested).toBe(90);
    expect(s.explanation).toBe("TCGplayer market: $86.29. Store markup 5%. Rounded to $90.");
  });
});
