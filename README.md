# Singles Desk

Singles Desk is a small staff app for Bleecker Trading, a sports and Pokemon card shop with stores in the West Village and on the Upper West Side. It connects to the Shopify store and Shopify POS that Bleecker already runs. Staff photograph a card or slab, Claude reads the label, the app suggests a price from market data with the math shown, and one click creates a quantity-1 Shopify product for that exact card. After that, a sale on either channel marks the card sold everywhere, online orders open a pull ticket for the display case, and a price watch flags cards that have sat too long or whose market moved. Built as a student consulting prototype for NYU Stern TECH-UB 1.

![Demo poster](demo/out/poster.png)

## The problem and the diagnosis

Bleecker sells sealed product, preorders and memorabilia online through Shopify, and uses Shopify POS (iPad and card reader) in both stores, with inventory visible across them. Individual cards, called singles, are not sold online. An employee told us why: a card could sell in the store while it is still listed online. Prices come from staff checking eBay sold listings by hand, and expensive cards can sit about three months before anyone reprices them. About 99% of singles are bought from customers, so every single is one of a kind.

Shopify already prevents a quantity-1 item from selling twice across POS and the online store when inventory is tracked. So the sync problem is mostly solved. What stops Bleecker is the labor: identifying, photographing, pricing and repricing thousands of one-of-a-kind cards as individual products costs too much staff time. The gap is creating and maintaining singles data, not syncing it.

Singles Desk attacks that labor in three places:

1. **Scan to list.** Photo in, Shopify product out: unique SKU, quantity 1, store location, available on POS and the online store.
2. **Availability guard.** A sale on either channel sets the card to sold everywhere. An online sale opens a pull ticket so staff take the card out of the case. Staff can hold a card. Every change goes to an append-only audit log.
3. **Price watch.** Flags cards in stock 30, 60 or 90+ days, or whose market moved 10% or more. A person approves each reprice, and changes of 15% or more need a manager. Approved prices go to Shopify.

AI does one job: reading the label from the photo. Pricing is deterministic math. eBay is used only as a price source.

## Screenshots

Inventory with the live activity feed:

![Inventory](demo/out/shots/01-inventory.png)

Scan to list. Claude reads the PSA label and the callouts tie each field to where it was read:

![Scan callouts](demo/out/shots/02-scan-callouts.png)

A POS sale flips the online product page to sold out:

![Sold out](demo/out/shots/06-sold-out.png)

Price watch:

![Price watch](demo/out/shots/08-price-watch.png)

More in [demo/out/shots](demo/out/shots): the price panel, the listed state, the live storefront page, the pull ticket, and a scan of the Japanese slab.

## Architecture

![Architecture](demo/out/architecture.png)

## What is live, sample and simulated

| Part | Status in this prototype | Notes |
|---|---|---|
| Label reading | Live | Claude Haiku reads each photo. The demo runs it through the Claude Code CLI on the build machine; with `ANTHROPIC_API_KEY` set it calls the Anthropic API directly (`claude-haiku-5-5`). Readings are cached by image hash. |
| TCGplayer market prices (raw cards) | Live | Real calls to the pokemontcg.io API, cached in `data/cache/prices/`. The API's own `updatedAt` on these prices is 2026/10/15. If the API fails, the app shows the last saved price, labeled `Sample data (saved <date>)`. |
| eBay sold comps (graded cards) | Sample data | Illustrative fixtures in `data/fixtures/ebay_sold/`, not real eBay data. Center prices are listed in `NOTES.md` for review. |
| Shopify product, inventory and price updates | Simulated | A mock gateway writes Shopify-shaped ids. The mock storefront at `/store` renders from the same database. The live Admin GraphQL code path is written (`src/lib/shopify/live.ts`) and needs store credentials. |
| POS sale and online order | Simulated | The `/sim` panel records them through the same code path a Shopify webhook would call. |
| Inventory | Demo data | 35 real Pokemon cards. Three are from a team member's collection (photos in `demo/assets/scans/`); the rest use catalog images. The fourth real card, Mega Charizard X ex PSA 9, is scanned and listed live in the demo. |

## Data model

SQLite, schema in [`db/schema.sql`](db/schema.sql). The tables that matter:

- `cards`: one row per physical card. `sku` (`BT-000123`), name, set, number, language, grader, grade, cert, store and case slot, `status` (`listed`, `held`, `sold`), `available` (0 or 1), list price, dates, and the Shopify ids.
- `price_comps`: every price observation used for a suggestion, with its source (`tcgplayer_market` or `ebay_sold_sample`).
- `price_changes`: every approved reprice, with the old and new price, the reason (the explanation string) and the role that approved it.
- `pull_tickets`: online orders waiting for staff to pull the card from the case.
- `events`: the append-only audit log behind the activity feed.

Example: listed cards by aging bucket and store.

```sql
SELECT
  location_id,
  CASE
    WHEN julianday('now') - julianday(listed_at) >= 90 THEN '90+ days'
    WHEN julianday('now') - julianday(listed_at) >= 60 THEN '60 to 89 days'
    WHEN julianday('now') - julianday(listed_at) >= 30 THEN '30 to 59 days'
    ELSE 'under 30 days'
  END AS bucket,
  COUNT(*) AS cards,
  SUM(list_price_cents) / 100.0 AS listed_value
FROM cards
WHERE status = 'listed'
GROUP BY location_id, bucket
ORDER BY location_id, bucket;
```

## How the double-sale guard works

Each card is quantity 1. A sale from either channel runs this inside one `BEGIN IMMEDIATE` transaction ([`src/lib/availability.ts`](src/lib/availability.ts)):

```sql
UPDATE cards
SET status = 'sold', available = 0, sold_at = ?, sold_channel = ?
WHERE id = ? AND available = 1;
```

Only one caller can change `available` from 1 to 0. Every other caller gets `changes === 0`, writes a `sale_rejected` event and returns `ALREADY_SOLD`. After the commit, the Shopify gateway sets the quantity to 0, so the online listing shows sold out. Online sales also open a pull ticket in the same transaction.

The test in [`tests/availability.test.ts`](tests/availability.test.ts) fires a POS sale and an online sale of the same card together with `Promise.all` and checks for exactly one `sold`, one `ALREADY_SOLD`, a final state of sold with `available = 0`, and both attempts in the audit log. `npm run race-demo` prints the same race as a table:

```
| Channel           | Result    | Code          |
|-------------------|-----------|---------------|
| POS, West Village | sold      |               |
| Online store      | rejected  | ALREADY_SOLD  |
```

## Security

- **Least-privilege Shopify scopes:** `read_products, write_products, read_inventory, write_inventory, read_locations, read_publications, write_publications`. The one-time setup script also needs `write_locations` to create the two store locations, and uploading local photos needs `write_files`. Both can be dropped after setup.
- **Tokens stay on the server and expire.** The Shopify access token comes from the client credentials grant, lives 24 hours, is held in server memory and is refreshed before expiry. Nothing reaches the browser.
- **A person approves every price change.** Changes of 15% or more need the manager role. The role switch in this prototype is a cookie for the demo, not authentication; production would use Shopify staff accounts and permissions.
- **The audit log is append-only,** enforced by database triggers that abort any `UPDATE` or `DELETE` on `events`. A test checks both.
- **No customer data is stored.** Orders are referenced by order number only.

## Cost per scan

About 2,000 input tokens and 300 output tokens on Claude Haiku 5.5, at $0.10 and $0.50 per million tokens: about $0.0004 per card. Readings are cached by image hash, so a rescan of the same photo costs nothing.

## Tested on 4 real cards

From a team member's collection: 2 raw cards, 2 PSA slabs, one of them Japanese. `npm run eval:reader` runs the reader on all four photos with the cache skipped and compares each field to the known values. Full output: [`demo/out/reader-eval.txt`](demo/out/reader-eval.txt).

| Photo | Name | Number | Language | Grader | Grade | Cert |
|---|---|---|---|---|---|---|
| Mega Charizard X ex, PSA 9 slab | pass | pass (023) | pass (EN) | pass | pass (9) | pass (168056873) |
| Mega Gengar ex, Japanese PSA 9 slab | pass | pass (230) | pass (JP) | pass | pass (9) | pass (167704134) |
| Emolga RC23, raw | pass | pass (RC23/RC25) | pass (EN) | pass (none) | pass (none) | pass (none) |
| Tynamo 113/086, raw | pass | pass (113/086) | pass (EN) | pass (none) | pass (none) | pass (none) |

24 of 24 fields correct on fresh reads, about 20 to 24 seconds per photo through the CLI. Numbers are compared on the part before the slash without leading zeros, because the PSA label prints `#230` while the card prints `230/193`. Two fixes came out of the eval: Haiku once returned `confidence` as a string, so the prompt now says it is a number from 0 to 1 and the parser accepts numeric strings; and labels print names in capitals, so readings are normalized to card capitalization (`MEGA CHARIZARD X ex` becomes `Mega Charizard X ex`).

## How to run

Mock mode needs Node 22 and nothing else:

```bash
npm install
npm run db:reset && npm run seed
npm run build && npm run start
```

Open http://localhost:3100. The POS and online order simulator is at `/sim`; the customer storefront is at `/store`. `npm test` runs the test suite. `npm run record` rebuilds everything and records the demo video.

Scanning a photo needs either the `claude` CLI logged in on the machine or `ANTHROPIC_API_KEY` in `.env.local`. Readings are cached in `data/cache/readings/` (not committed); `npm run prewarm` reads the four demo photos once so the demo runs without waiting on the model.

Live Shopify mode: copy `.env.example` to `.env.local`, set

```
SHOPIFY_MODE=live
SHOPIFY_SHOP=your-store.myshopify.com
SHOPIFY_CLIENT_ID=...
SHOPIFY_CLIENT_SECRET=...
SHOPIFY_STOREFRONT_PASSWORD=...
SHOPIFY_API_VERSION=2026-10
```

then run `npm run shopify:setup` once to create the locations, collections and products. The live path is written against the 2026-10 Admin API docs and has not been run against a store yet.

## Roadmap

- **eBay as a selling channel,** only after a pilot shows zero double-sales across POS and the online store.
- **Sports cards,** priced from eBay sold comps the same way graded Pokemon cards are.
- **PSA cert lookup** to confirm the grade and cert number read from the label.
- **Barcode scanning** of the slab label as a second check next to the photo reading.
