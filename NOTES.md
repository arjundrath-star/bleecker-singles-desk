# Singles Desk build notes

Running log: decisions, fallbacks, open items.

## Audit (section 0), 2026-12-07

Audit passed. Nothing blocking. Environment: Node 22.22.0, npm 10.9.4, gh logged in, Claude Code 2.1.337, ffmpeg in ~/.local/bin, sudo available, no ANTHROPIC_API_KEY (reader uses the CLI path; `claude -p ... --model haiku` returned OK).

Decisions made without stopping:

1. **pokemontcg.io is flaky.** At audit time `api.pokemontcg.io/v2` returned 500/502/503 on roughly 2 of 3 requests (the image CDN was fine). It is not down: retries succeed. Decision: every call retries up to 4 times (8 s timeout each, short backoff; seed uses 12 attempts), and every successful response is cached in `data/cache/prices/` and committed. I looked at TCGdex as a backup source and rejected it: its TCGplayer mapping for Emolga RC23 points at the wrong product ($2.96 market vs $86.29), which would make the price watch demo misleading.
2. **Next.js 16.5 ships with `cacheComponents: true`**, which rejects `export const dynamic = 'force-dynamic'` (required by section 4). Turned Cache Components off in `next.config.ts`.
3. **Explanation example arithmetic.** Section 7.3's example "Median ... $412 ... Rounded to $430" does not match the ladder rule: 412 x 1.05 = 432.60, nearest $5 is $435. The code follows the rule; the test asserts the exact format with $435.
4. **Freshness label.** A cached pokemontcg.io response younger than 12 hours is shown as `Live` with its fetch time, because it came from a real API call minutes earlier and keeps the recording off the network. Older cache, or a fallback after a failed call, shows `Sample data (saved <date>)` and the "TCGplayer is unreachable" line.
5. **Sold comps for raw cards** use the noun "sold copies" instead of "sold slabs" in the explanation string. Same format otherwise.
6. **Held cards** reject a sale with code `ON_HOLD` and "Sale rejected: BT-xxxxxx is on hold." The spec's `ALREADY_SOLD` applies to sold cards.
7. **Reviewed cards leave the aging list.** A card whose price was approved in the last 30 days is not flagged for aging again (it is still flagged if the market moves 10% or more). Otherwise an approved row would reappear immediately.
8. **Store select** in the header filters the inventory table (All stores, West Village, Upper West Side), stored in a cookie. Default is All stores.
9. **Extra files beyond section 5:** `src/lib/views.ts` (row serializers), `src/lib/shell.ts` (shared header props), `src/lib/store-products.ts` (storefront-only products), `src/lib/reader/prompt.ts`, `src/components/DaysInStock.tsx`, `src/app/api/photos/[key]/route.ts` (serves local scan photos), `tests/helpers.ts`.
10. **pokemontcg.io prices are dated.** The API's `tcgplayer.updatedAt` is 2026/10/15 for every card I checked. The value is still what the live API returns today; the README says so.
11. **Filler cert numbers are left empty.** Inventing PSA cert numbers would look like real records.

## Fallbacks used

- None for the reader so far (CLI works).
- pokemontcg.io: retries plus committed cache (see audit 1).

## Fixture center prices (sample data, please check)

All eBay comps are illustrative, generated around these centers with a +-10 to 15% spread over the last ~44 days.

| Card | Grade | Center |
|---|---|---|
| Mega Charizard X ex MEP 023 | PSA 9 | $160 |
| Mega Gengar ex M2a 230/193 (JP) | PSA 9 | $200 |
| Umbreon VMAX 215 Evolving Skies | PSA 10 | $3,800 |
| Rayquaza VMAX 218 Evolving Skies | BGS 9.5 | $1,450 |
| Gengar VMAX 271 Fusion Strike | PSA 10 | $1,900 |
| Giratina V 186 Lost Origin | PSA 9 | $700 |
| Charizard 4 Base Set | PSA 7 | $1,050 |
| Blastoise 2 Base Set | PSA 8 | $420 |
| Venusaur 15 Base Set | BGS 8.5 | $330 |
| Umbreon ex 161 Prismatic Evolutions | PSA 10 | $2,400 |
| Charizard-GX SV49 Hidden Fates | CGC 9.5 | $800 |
| Mew ex 232 Paldean Fates | PSA 10 | $1,500 |
| Lugia 9 Neo Genesis | PSA 8 | $600 |
| Charizard VMAX SV107 Shining Fates | PSA 10 | $260 |

Raw cards use the live TCGplayer market from pokemontcg.io (list in the seed output). Deliberate market movers: Sylveon ex 156 (listed 18% over), Charizard ex 223 OBF (15% over), Greninja ex 214 (13% under), Gengar VMAX 271 PSA 10 (17% under).

## Open items

- Shopify live mode (13.9): code written and typechecked against the 2026-10 Admin API docs, not run. Needs `.env.local` credentials. Setup also needs `write_locations` (locationAdd) and `write_files` (local photo upload) on top of the documented scopes.
