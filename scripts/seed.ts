// Seeds about 35 listed singles. Reproducible: fixed data below, a seeded PRNG
// for comp spreads, dates relative to the day you run it, and market prices
// from pokemontcg.io (cached in data/cache/prices so it works offline).
import fs from "node:fs";
import path from "node:path";
import { listCard, hold } from "@/lib/availability";
import { closeDb, getDb } from "@/lib/db";
import { logEvent } from "@/lib/events";
import { fixtureDir, fixtureSlug, loadFixture } from "@/lib/prices/ebay-sample";
import { getMarketQuote } from "@/lib/prices/tcgplayer";
import { ladder, STORE_MARKUP, suggestFromComps, toCents } from "@/lib/pricing";
import type { Grader, LocationId } from "@/lib/ports";

const DAY = 86_400_000;
const now = new Date();
const daysAgoIso = (d: number, hour = 15) => {
  const t = new Date(now.getTime() - d * DAY);
  t.setUTCHours(hour, (d * 7) % 60, 0, 0);
  return t.toISOString();
};

function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- eBay sample fixtures ----------
type FixtureSpec = { name: string; number: string; grader: Grader | null; grade: string | null; language: "EN" | "JP"; center: number; title: string };

function ensureFixture(f: FixtureSpec, seed: number) {
  const slug = fixtureSlug(f);
  if (loadFixture(slug)) return slug;
  const rnd = mulberry32(seed);
  const n = 6 + Math.floor(rnd() * 5); // 6..10
  const comps = Array.from({ length: n }, (_, i) => {
    const spread = (rnd() * 2 - 1) * (0.1 + rnd() * 0.05); // +-10 to 15%
    const price = Math.round(f.center * (1 + spread) * 100) / 100;
    const ago = 1 + Math.floor((i / n) * 40 + rnd() * 3); // within the last ~44 days
    return { price: Math.round(price), sold_at: new Date(now.getTime() - ago * DAY).toISOString().slice(0, 10), title: f.title };
  });
  fs.mkdirSync(fixtureDir(), { recursive: true });
  fs.writeFileSync(
    path.join(fixtureDir(), `${slug}.json`),
    JSON.stringify({ note: "Illustrative sample comps, not real eBay data", center_price: f.center, comps }, null, 2) + "\n",
  );
  return slug;
}

// ---------- the 4 real cards ----------
const SCANS = "demo/assets/scans";
const REAL_FIXTURES: FixtureSpec[] = [
  { name: "Mega Charizard X ex", number: "023", grader: "PSA", grade: "9", language: "EN", center: 160,
    title: "2025 Pokemon MEP Black Star Promo Mega Charizard X ex #023 Ultra-Premium Collection PSA 9" },
  { name: "Mega Gengar ex", number: "230/193", grader: "PSA", grade: "9", language: "JP", center: 200,
    title: "2025 Pokemon Japanese M2a Mega Gengar ex 230/193 Mega Attack Rare PSA 9" },
];

// ---------- filler ----------
type Filler = { id: string; grader?: Grader; grade?: string; center?: number; loc: LocationId; days: number; factor?: number; held?: boolean };
const FILLER: Filler[] = [
  // raw, priced from TCGplayer market
  { id: "sv3pt5-199", loc: "WV", days: 3 },
  { id: "sv3pt5-200", loc: "UWS", days: 8, held: true },
  { id: "sv3pt5-173", loc: "WV", days: 15 },
  { id: "sv4pt5-234", loc: "UWS", days: 4, factor: 1.02 },
  { id: "sv8-238", loc: "WV", days: 9 },
  { id: "sv8pt5-156", loc: "UWS", days: 21, factor: 1.18 }, // market moved down
  { id: "sv8pt5-155", loc: "WV", days: 2 },
  { id: "sv8pt5-167", loc: "UWS", days: 11, factor: 0.98 },
  { id: "sv3-223", loc: "WV", days: 26, factor: 1.15 }, // market moved down
  { id: "sv2-269", loc: "UWS", days: 17 },
  { id: "sv6-214", loc: "WV", days: 14, factor: 0.87 }, // market moved up
  { id: "sv3pt5-198", loc: "UWS", days: 34, factor: 1.03 },
  { id: "sv3pt5-201", loc: "WV", days: 38 },
  { id: "sv9-184", loc: "UWS", days: 5 },
  { id: "swsh12pt5gg-GG70", loc: "WV", days: 47, factor: 0.97 },
  { id: "swsh12pt5-160", loc: "UWS", days: 52 },
  { id: "sv3pt5-166", loc: "WV", days: 66 },
  { id: "sv5-209", loc: "UWS", days: 19 },
  { id: "xy12-11", loc: "WV", days: 103, factor: 1.02 },
  { id: "base1-10", loc: "UWS", days: 41 },
  // graded, priced from eBay sold sample comps
  { id: "swsh7-215", grader: "PSA", grade: "10", center: 3800, loc: "WV", days: 7 },
  { id: "swsh7-218", grader: "BGS", grade: "9.5", center: 1450, loc: "UWS", days: 23 },
  { id: "swsh8-271", grader: "PSA", grade: "10", center: 1900, loc: "WV", days: 13, factor: 0.83 }, // market moved up
  { id: "swsh11-186", grader: "PSA", grade: "9", center: 700, loc: "UWS", days: 1 },
  { id: "base1-4", grader: "PSA", grade: "7", center: 1050, loc: "WV", days: 118, factor: 1.04 },
  { id: "base1-2", grader: "PSA", grade: "8", center: 420, loc: "UWS", days: 31 },
  { id: "base1-15", grader: "BGS", grade: "8.5", center: 330, loc: "WV", days: 57 },
  { id: "sv8pt5-161", grader: "PSA", grade: "10", center: 2400, loc: "UWS", days: 10 },
  { id: "sma-SV49", grader: "CGC", grade: "9.5", center: 800, loc: "WV", days: 74, factor: 0.97 },
  { id: "sv4pt5-232", grader: "PSA", grade: "10", center: 1500, loc: "UWS", days: 25 },
  { id: "neo1-9", grader: "PSA", grade: "8", center: 600, loc: "WV", days: 96 },
  { id: "swsh45sv-SV107", grader: "PSA", grade: "10", center: 260, loc: "UWS", days: 28 },
];

const usedSlots = new Set(["WV|Case B, slot 14", "UWS|Case A, slot 3", "WV|Case C, slot 2", "WV|Case C, slot 7"]);
const slotRnd = mulberry32(42);
function pickSlot(loc: LocationId, graded: boolean): string {
  const cases = graded ? ["A", "B"] : loc === "WV" ? ["C", "D"] : ["B", "C"];
  for (;;) {
    const s = `Case ${cases[Math.floor(slotRnd() * cases.length)]}, slot ${1 + Math.floor(slotRnd() * 20)}`;
    if (!usedSlots.has(`${loc}|${s}`)) {
      usedSlots.add(`${loc}|${s}`);
      return s;
    }
  }
}

async function main() {
  const db = getDb();
  const existing = (db.prepare("SELECT COUNT(*) AS n FROM cards").get() as { n: number }).n;
  if (existing > 0) {
    console.error("Database already has cards. Run npm run db:reset first.");
    process.exit(1);
  }
  const notes: string[] = [];
  REAL_FIXTURES.forEach((f, i) => ensureFixture(f, 1000 + i));

  // Mega Gengar ex PSA 9 JP: UWS, Case A, slot 3, 6 days.
  {
    const fx = loadFixture(fixtureSlug(REAL_FIXTURES[1]))!;
    const s = suggestFromComps(fx.comps, now)!;
    await listCard({
      name: "Mega Gengar ex", set_name: "M2a, Mega Attack Rare", set_code: "M2a", number: "230/193", language: "JP",
      grader: "PSA", grade: "9", cert_number: "167704134", photo_path: `${SCANS}/mega-gengar-ex-m2a-230-psa9-jp.jpg`,
      catalog_image_url: null, catalog_id: null, location_id: "UWS", case_slot: "Case A, slot 3",
      list_price_cents: toCents(s.suggested), cost_basis_cents: toCents(s.suggested * 0.6),
      acquired_at: daysAgoIso(7), listed_at: daysAgoIso(6),
    }, { comps: fx.comps.map((c) => ({ source: "ebay_sold_sample", price_cents: toCents(c.price), observed_at: c.sold_at, note: c.title })), eventAt: daysAgoIso(6) });
  }

  // Emolga RC23 raw: WV, Case C, slot 2, listed 94 days ago at $99.
  // Tynamo 113/086 raw: WV, Case C, slot 7, 12 days.
  for (const r of [
    { id: "bw11-RC23", number: "RC23", photo: "emolga-rc23-raw.jpg", slot: "Case C, slot 2", days: 94, price: 99 },
    { id: "zsv10pt5-113", number: "113/086", photo: "tynamo-blk-113-raw.jpg", slot: "Case C, slot 7", days: 12, price: null as number | null },
  ]) {
    const q = await getMarketQuote(r.id, { preferFresh: true, attempts: 12 });
    if (!q) throw new Error(`No price for ${r.id}; the API is down and nothing is cached.`);
    const list = r.price ?? ladder(q.market * (1 + STORE_MARKUP));
    await listCard({
      name: q.card.name, set_name: q.card.setName, set_code: q.card.setCode, number: r.number, language: "EN",
      grader: null, grade: null, cert_number: null, photo_path: `${SCANS}/${r.photo}`,
      catalog_image_url: q.card.imageLarge, catalog_id: q.card.id, location_id: "WV", case_slot: r.slot,
      list_price_cents: toCents(list), cost_basis_cents: toCents(list * 0.55),
      acquired_at: daysAgoIso(r.days + 2), listed_at: daysAgoIso(r.days),
    }, { comps: [{ source: "tcgplayer_market", price_cents: toCents(q.market), observed_at: q.fetchedAt, note: q.label }], eventAt: daysAgoIso(r.days) });
    notes.push(`${q.card.name} ${r.number} raw: market ${q.market} (${q.label}), list ${list}`);
  }

  let dropped = 0;
  const heldIds: number[] = [];
  for (const [i, f] of FILLER.entries()) {
    const q = await getMarketQuote(f.id, { preferFresh: true, attempts: 12 });
    if (!q) {
      console.warn(`Dropped ${f.id}: did not resolve on pokemontcg.io`);
      dropped++;
      continue;
    }
    const c = q.card;
    let listDollars: number;
    let comps: { source: string; price_cents: number; observed_at: string; note: string | null }[];
    if (f.grader) {
      const spec: FixtureSpec = {
        name: c.name, number: c.number, grader: f.grader, grade: f.grade!, language: "EN", center: f.center!,
        title: `${c.setName} ${c.name} #${c.number} ${f.grader} ${f.grade}`,
      };
      const fx = loadFixture(ensureFixture(spec, 2000 + i))!;
      const s = suggestFromComps(fx.comps, now)!;
      listDollars = ladder(s.median * (1 + STORE_MARKUP) * (f.factor ?? 1));
      comps = fx.comps.map((x) => ({ source: "ebay_sold_sample", price_cents: toCents(x.price), observed_at: x.sold_at, note: x.title }));
      notes.push(`${c.name} ${c.number} ${f.grader} ${f.grade}: sample center ${f.center}, list ${listDollars}`);
    } else {
      listDollars = ladder(q.market * (1 + STORE_MARKUP) * (f.factor ?? 1));
      comps = [{ source: "tcgplayer_market", price_cents: toCents(q.market), observed_at: q.fetchedAt, note: q.label }];
      notes.push(`${c.name} ${c.number} raw: market ${q.market} (${q.label}), list ${listDollars}`);
    }
    const card = await listCard({
      name: c.name, set_name: c.setName, set_code: c.setCode, number: c.number, language: "EN",
      grader: f.grader ?? null, grade: f.grade ?? null, cert_number: null, photo_path: null,
      catalog_image_url: c.imageLarge, catalog_id: c.id, location_id: f.loc, case_slot: pickSlot(f.loc, !!f.grader),
      list_price_cents: toCents(listDollars), cost_basis_cents: toCents(listDollars * 0.6),
      acquired_at: daysAgoIso(f.days + 1), listed_at: daysAgoIso(f.days, 14 + (i % 6)),
    }, { comps, eventAt: daysAgoIso(f.days, 14 + (i % 6)) });
    if (f.held) heldIds.push(card.id);
  }
  for (const id of heldIds) await hold(id);

  const n = (db.prepare("SELECT COUNT(*) AS n FROM cards WHERE status = 'listed'").get() as { n: number }).n;
  logEvent(db, { card_id: null, type: "system", channel: "system", location_id: null, message: `Demo data loaded: ${n} singles listed across both stores.` });
  console.log(notes.join("\n"));
  console.log(`\nSeeded ${n} listed singles (${heldIds.length} held, ${dropped} dropped).`);
  closeDb();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
