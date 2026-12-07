// TCGplayer market prices via the pokemontcg.io API (Live), with a file cache.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { repoRoot } from "../db";
import { normalizeNumber, slugify } from "../ids";

const BASE = "https://api.pokemontcg.io/v2";
const TIMEOUT_MS = 8_000;
const ATTEMPTS = 4; // the API returns intermittent 5xx; retry before falling back
export const FRESH_MS = 12 * 3_600_000;

const PriceBlock = z.object({ market: z.number().nullable().optional() }).passthrough();
const ApiCard = z.object({
  id: z.string(),
  name: z.string(),
  number: z.string(),
  set: z.object({ id: z.string(), name: z.string(), ptcgoCode: z.string().optional() }).passthrough(),
  images: z.object({ small: z.string(), large: z.string() }).partial().optional(),
  tcgplayer: z
    .object({
      updatedAt: z.string().optional(),
      prices: z.record(z.string(), PriceBlock).optional(),
    })
    .passthrough()
    .optional(),
}).passthrough();
type ApiCard = z.infer<typeof ApiCard>;

export type CatalogCard = {
  id: string;
  name: string;
  number: string;
  setName: string;
  setCode: string | null;
  imageLarge: string | null;
  imageSmall: string | null;
  market: number | null;
  priceUpdatedAt: string | null;
};

export type MarketQuote = {
  card: CatalogCard;
  market: number;
  fetchedAt: string;
  live: boolean;
  label: string; // "Live" or "Sample data (saved Dec 7)"
  warning?: string;
};

const MARKET_ORDER = ["holofoil", "normal", "reverseHolofoil", "1stEditionHolofoil"];

export function toCatalogCard(d: ApiCard): CatalogCard {
  const prices = d.tcgplayer?.prices ?? {};
  const market = MARKET_ORDER.map((k) => prices[k]?.market).find((m) => m != null) ?? null;
  return {
    id: d.id, name: d.name, number: d.number, setName: d.set.name, setCode: d.set.ptcgoCode ?? d.set.id,
    imageLarge: d.images?.large ?? null, imageSmall: d.images?.small ?? null,
    market, priceUpdatedAt: d.tcgplayer?.updatedAt ?? null,
  };
}

const cacheDir = () => path.join(repoRoot(), "data", "cache", "prices");
const cardCacheFile = (id: string) => path.join(cacheDir(), `${id}.json`);

type CardCache = { fetched_at: string; source: string; data: unknown };

function readCache(file: string): CardCache | null {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as CardCache;
  } catch {
    return null;
  }
}

function writeCache(file: string, data: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const body: CardCache = { fetched_at: new Date().toISOString(), source: "api.pokemontcg.io/v2", data };
  fs.writeFileSync(file, JSON.stringify(body, null, 2) + "\n");
}

async function fetchJson(url: string, attempts = ATTEMPTS): Promise<unknown> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Accept: "application/json" } });
      if (r.ok) return await r.json();
      if (r.status === 404) throw Object.assign(new Error("404"), { notFound: true });
      last = new Error(`HTTP ${r.status}`);
    } catch (err) {
      if ((err as { notFound?: boolean }).notFound) throw err;
      last = err;
    }
    await new Promise((res) => setTimeout(res, 400 * (i + 1)));
  }
  throw last instanceof Error ? last : new Error(String(last));
}

export function savedLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
}

function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });
}

/**
 * Market quote for a catalog card. With preferFresh, a cached response younger
 * than 12 hours is reused (it came from a real API call; fetchedAt says when).
 */
export async function getMarketQuote(catalogId: string, opts: { preferFresh?: boolean; attempts?: number } = {}): Promise<MarketQuote | null> {
  const file = cardCacheFile(catalogId);
  const cached = readCache(file);
  if (opts.preferFresh && cached && Date.now() - new Date(cached.fetched_at).getTime() < FRESH_MS) {
    const card = toCatalogCard(ApiCard.parse(cached.data));
    if (card.market != null) return { card, market: card.market, fetchedAt: cached.fetched_at, live: true, label: "Live" };
  }
  try {
    const json = (await fetchJson(`${BASE}/cards/${encodeURIComponent(catalogId)}`, opts.attempts)) as { data: unknown };
    const parsed = ApiCard.parse(json.data);
    writeCache(file, parsed);
    const card = toCatalogCard(parsed);
    if (card.market == null) return null;
    return { card, market: card.market, fetchedAt: new Date().toISOString(), live: true, label: "Live" };
  } catch {
    if (!cached) return null;
    const card = toCatalogCard(ApiCard.parse(cached.data));
    if (card.market == null) return null;
    return {
      card, market: card.market, fetchedAt: cached.fetched_at, live: false,
      label: `Sample data (saved ${savedLabel(cached.fetched_at)})`,
      warning: `TCGplayer is unreachable. Showing the last saved price from ${longDate(cached.fetched_at)}.`,
    };
  }
}

/** Find the catalog card by name and number. Cached, including "no match". */
export async function searchCatalog(name: string, number: string): Promise<CatalogCard | null> {
  const num = normalizeNumber(number);
  const file = path.join(cacheDir(), `search-${slugify(`${name} ${num}`)}.json`);
  const cached = readCache(file);
  const fromData = (data: unknown): CatalogCard | null => {
    const arr = z.array(ApiCard).safeParse(data);
    if (!arr.success || arr.data.length === 0) return null;
    const exact = arr.data.find((c) => normalizeNumber(c.number) === num) ?? arr.data[0];
    return toCatalogCard(exact);
  };
  if (cached && Date.now() - new Date(cached.fetched_at).getTime() < FRESH_MS) return fromData(cached.data);
  try {
    const q = `name:"${name.replace(/"/g, "")}" number:${num}`;
    const json = (await fetchJson(`${BASE}/cards?q=${encodeURIComponent(q)}&pageSize=10`)) as { data: unknown[] };
    const data = z.array(ApiCard).parse(json.data);
    writeCache(file, data);
    for (const c of data) writeCache(cardCacheFile(c.id), c);
    return fromData(data);
  } catch {
    return cached ? fromData(cached.data) : null;
  }
}

export async function getCatalogCard(id: string): Promise<CatalogCard | null> {
  const q = await getMarketQuote(id, { preferFresh: true });
  if (q) return q.card;
  const cached = readCache(cardCacheFile(id));
  return cached ? toCatalogCard(ApiCard.parse(cached.data)) : null;
}
