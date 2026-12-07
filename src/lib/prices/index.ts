// Price source rule: graded cards price from eBay sold comps, raw cards from TCGplayer market.
import { suggestFromComps, suggestFromMarket, toCents, type Comp } from "../pricing";
import { fixtureSlug, loadFixture } from "./ebay-sample";
import { getMarketQuote, type CatalogCard } from "./tcgplayer";

export const GRADED_RULE = "Graded cards are priced from sold slabs, not raw card prices.";
export const RAW_RULE = "Raw cards are priced from TCGplayer market.";

export type PriceQuote = {
  source: "tcgplayer_market" | "ebay_sold_sample" | null;
  sourceTag: "Live" | "Sample data";
  sourceDetail: string;
  rule: string;
  warning?: string;
  comps: (Comp & { used: boolean })[];
  market: number | null;
  marketFetchedAt: string | null;
  suggestedCents: number | null;
  explanation: string | null;
  compRows: { source: string; price_cents: number; observed_at: string; note: string | null }[];
};

type CardKey = { name: string; number: string; grader: string | null; grade: string | null; language: string };

export function quoteFromFixture(card: CardKey, today: Date, rule: string): PriceQuote | null {
  const fx = loadFixture(fixtureSlug(card));
  if (!fx) return null;
  const s = suggestFromComps(fx.comps, today, card.grader ? "sold slabs" : "sold copies");
  const usedSet = new Set(s?.used ?? []);
  return {
    source: "ebay_sold_sample", sourceTag: "Sample data", sourceDetail: fx.note, rule,
    comps: [...fx.comps].sort((a, b) => b.sold_at.localeCompare(a.sold_at)).map((c) => ({ ...c, used: usedSet.has(c) })),
    market: null, marketFetchedAt: null,
    suggestedCents: s ? toCents(s.suggested) : null, explanation: s?.explanation ?? null,
    compRows: fx.comps.map((c) => ({ source: "ebay_sold_sample", price_cents: toCents(c.price), observed_at: c.sold_at, note: c.title })),
  };
}

export async function priceFor(card: CardKey, catalog: CatalogCard | null, today = new Date()): Promise<PriceQuote | null> {
  if (card.grader) return quoteFromFixture(card, today, GRADED_RULE);
  if (catalog) {
    const q = await getMarketQuote(catalog.id, { preferFresh: true });
    if (q) {
      const s = suggestFromMarket(q.market);
      return {
        source: "tcgplayer_market", sourceTag: q.live ? "Live" : "Sample data",
        sourceDetail: q.live ? "TCGplayer market price from the pokemontcg.io API" : q.label,
        rule: RAW_RULE, warning: q.warning, comps: [], market: q.market, marketFetchedAt: q.fetchedAt,
        suggestedCents: toCents(s.suggested), explanation: s.explanation,
        compRows: [{ source: "tcgplayer_market", price_cents: toCents(q.market), observed_at: q.fetchedAt, note: q.label }],
      };
    }
  }
  return quoteFromFixture(card, today, "No TCGplayer match for this card. Priced from sold copies.");
}
