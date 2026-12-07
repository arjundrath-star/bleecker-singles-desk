# Singles Desk: one-shot build spec

You are Claude Code (Opus) on a Linux VPS. The user has left. **You will not get answers to questions.** Build everything in this file end to end, verify it yourself, and finish with the final report in section 15. Every decision you need is specified here. Where something is not specified, pick the simplest option that satisfies the acceptance criteria and note it in the report.

---

## 0. Spec audit (first, 5 minutes maximum)

Before writing any code, read this whole file once as a reviewer and check it against the environment (`node -v`, `gh auth status`, `claude --version`, network to `api.pokemontcg.io`).

- **Blocking problem** = something that would make the build impossible or the demo misleading: a contradiction between sections, a required tool that cannot be installed, an API that cannot work as specified with no fallback in this file. If you find one, **stop immediately** and reply with a short list: the problem, the section, and your proposed fix. Do not start building.
- **Anything smaller** (a better library choice, an unclear detail, a wrong API field name, a minor gap): decide it yourself, write the decision in `NOTES.md` under "Audit", and continue without stopping.
- If nothing is blocking, write "Audit passed" plus your notes in `NOTES.md` and go straight to section 3. Do not message the user.

---

## 1. Operating rules (read twice)

1. **Never ask, never wait** (the only exception is a blocking problem found in the section 0 audit). Every blocker has a fallback listed in this file. Use it and log it in `NOTES.md` (a running log you keep at the repo root: decisions, fallbacks, open items).
2. **Work directory:** `~/bleecker-singles-desk`. Create it if missing. Copy this file there as `BUILD_PROMPT.md`. The user attached 4 card photos to the first message; save them to `demo/assets/scans/` using the exact file names in section 8.1 (match each photo to its card by looking at it). If you cannot write the attachments to disk, use the 8.1 fallback.
3. **Commit after every step in section 13** with a clear message. Push if `gh` is logged in (see 3.3). The app must build (`npm run build`) and tests must pass at every commit.
4. **Verify, do not assume.** After building any screen, run the app, take a Playwright screenshot, and look at it with the Read tool. After recording, extract frames and look at them. Fix what you see.
5. **Honesty in the product.** Every number shown comes from a real computation over the database or a labeled source. Labels: `Live` (real API call), `Sample data` (fixture file), `Simulated` (mock Shopify or simulated POS/online order). Never present sample or simulated data as real.
6. **Copy rules (UI, README, captions):** sentence case; no em dashes; no " · " middle-dot strings; no emoji; no exclamation marks; no marketing words ("seamless", "powerful", "revolutionize", "effortless"). Buttons are verbs and the result message uses the same verb ("List on Shopify" produces "Listed on Shopify").
7. **Scope discipline.** Build exactly what is specified. Do not add auth, i18n, theme toggles, settings pages, charts, or extra screens.
8. **Time budget:** about 2 hours 45 minutes total. Section 13 gives per-step budgets and a cut ladder. Follow the cut ladder if you fall behind; never cut a "never cut" item.

---

## 2. Context and the idea (this is graded, get the story right)

Student consulting project (NYU Stern TECH-UB 1) for **Bleecker Trading**, a sports and Pokemon card shop with two Manhattan stores:

- **West Village**: 96 Christopher St, New York, NY 10014 (short code `WV`)
- **Upper West Side**: 185 W 80th St, New York, NY 10024 (short code `UWS`)

From an employee interview: they use Shopify for the online store and Shopify POS (iPad and card reader) in store, with inventory visible across both stores. The online store sells sealed product, preorders and memorabilia. **Individual cards (singles) are not sold online** because a card could sell in store while still listed online. Prices come from eBay sold listings checked by staff. Expensive cards can sit about 3 months before anyone reprices them. About 99% of singles are bought from customers, so each single is one of a kind.

**Diagnosis:** Shopify already prevents a quantity-1 item from selling twice across POS and the online store when inventory is tracked. So singles are not stored as individual quantity-1 product records today, because identifying, photographing, pricing and repricing thousands of one-of-a-kind items by hand costs too much staff time. **The gap is the labor of creating and maintaining singles data, not syncing.**

**Product: Singles Desk**, a small app that connects to Bleecker's existing Shopify. It does not replace their storefront, payments or POS.

1. **Scan to list:** photo of a card or slab, Claude reads the label, price comps load, a price is suggested with visible math, one click creates a Shopify product (unique SKU, quantity 1, store location) available on POS and the online store.
2. **Availability guard:** a sale on either channel sets the card to sold everywhere; an online sale creates a pull ticket so staff remove the card from the display case; staff can hold a card; every change goes to an append-only audit log.
3. **Price watch:** flags cards aged 30, 60 or 90+ days or whose market moved 10% or more; staff approve each reprice (changes of 15% or more need a manager); approved prices push to Shopify.

**AI does exactly one job: reading the label from the photo.** Pricing is deterministic math. eBay is a price data source only (selling on eBay is a future phase, not built).

---

## 3. Environment setup (do it yourself)

3.1. Ensure: Node 22 LTS (install via nvm if missing or older than 20), npm, git, ffmpeg (`sudo apt-get install -y ffmpeg`; if sudo is unavailable, use the `ffmpeg-static` npm package and call its binary path). Playwright Chromium: `npx playwright install --with-deps chromium` (if `--with-deps` fails without sudo, run `npx playwright install chromium` and continue).

3.2. Card reader check: run `claude -p "Reply with the word OK" --model haiku --output-format json` from `/tmp`. If it returns JSON whose `result` contains OK, the CLI reader works. If it fails or prompts for login, use the fallback in 7.1.

3.3. GitHub: run `gh auth status`. If logged in: after the first commit run `gh repo create bleecker-singles-desk --public --source . --remote origin --push`, then push after every commit. If not logged in or gh is missing: never start a login. Commit locally and record "push to GitHub" as an open item.

---

## 4. Stack (fixed, do not substitute)

- Next.js (latest stable, App Router, `src/` dir), TypeScript strict, Tailwind CSS.
- Scaffold without prompts into a temp dir and move into the repo (the repo already has files): `npx create-next-app@latest /tmp/sd-scaffold --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --yes`, then copy its contents into the repo root without overwriting `BUILD_PROMPT.md`, `NOTES.md`, `demo/`.
- `better-sqlite3` for SQLite. In `next.config.ts` set `serverExternalPackages: ['better-sqlite3', 'sharp']`. Every route handler and server action that touches the DB: `export const runtime = 'nodejs'` and `export const dynamic = 'force-dynamic'`.
- `zod` for all external data. `sharp` for image resizing. `vitest` for tests. `playwright` (library use) for recording. `tsx` for scripts.
- Font: **Archivo** via `next/font/google` with the `wdth` axis enabled (`axes: ['wdth']`). One family only.
- No UI kit, no component library, no icon pack. Draw the few icons you need as inline SVG.
- DB file: `data/singles.db` (gitignored). Seed reproducible from code.

---

## 5. Repository layout (create exactly this)

```
bleecker-singles-desk/
  BUILD_PROMPT.md  NOTES.md  README.md  .env.example  .gitignore
  db/schema.sql
  data/                      (gitignored except data/fixtures/ and data/cache/prices/)
    fixtures/ebay_sold/*.json
    cache/readings/*.json    (gitignored)
    cache/prices/*.json      (committed after first successful fetch, so recording never depends on the network)
  demo/
    assets/scans/*.jpg       (the 4 real photos)
    record.ts  qa.ts  architecture.html
    out/                     (gitignored except files listed in 12.7)
  scripts/ seed.ts  reset.ts  prewarm.ts  race-demo.ts  reader-eval.ts  shopify-setup.ts
  src/
    app/
      layout.tsx  globals.css
      page.tsx                (Inventory)
      scan/page.tsx
      watch/page.tsx
      tickets/page.tsx
      store/page.tsx  store/[handle]/page.tsx     (mock storefront)
      sim/page.tsx            (Shopify POS simulator panel)
      api/events/route.ts  api/scan/route.ts  api/list/route.ts  api/sale/route.ts
      api/hold/route.ts  api/reprice/route.ts  api/tickets/route.ts  api/cards/route.ts
    lib/
      db.ts  ids.ts  pricing.ts  availability.ts  watch.ts  events.ts  roles.ts  ports.ts
      reader/claude-cli.ts  reader/claude-api.ts  reader/cache.ts  reader/index.ts
      prices/tcgplayer.ts  prices/ebay-sample.ts  prices/index.ts
      shopify/mock.ts  shopify/live.ts  shopify/index.ts
    components/  CardTable  EventFeed  PriceSticker  StatusChip  SourceTag  ScanCallouts  Toast  Nav
  tests/ pricing.test.ts  availability.test.ts  watch.test.ts  reader.test.ts
```

npm scripts: `dev`, `build`, `start` (port 3100), `test`, `db:reset`, `seed`, `prewarm`, `race-demo`, `eval:reader`, `record`, `qa`, `shopify:setup`.

---

## 6. Data model (`db/schema.sql`, use as written)

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE locations (
  id TEXT PRIMARY KEY,               -- 'WV' | 'UWS'
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  shopify_location_id TEXT
);

CREATE TABLE cards (
  id INTEGER PRIMARY KEY,
  sku TEXT NOT NULL UNIQUE,          -- 'BT-000123'
  name TEXT NOT NULL,
  set_name TEXT NOT NULL,
  set_code TEXT,
  number TEXT NOT NULL,              -- as printed, e.g. 'RC23', '113/086', '023'
  language TEXT NOT NULL CHECK (language IN ('EN','JP')),
  grader TEXT CHECK (grader IN ('PSA','BGS','CGC')),
  grade TEXT,                        -- '9', '10', '9.5'
  cert_number TEXT UNIQUE,
  photo_path TEXT,                   -- local scan photo
  catalog_image_url TEXT,
  catalog_id TEXT,                   -- pokemontcg.io id when matched
  location_id TEXT NOT NULL REFERENCES locations(id),
  case_slot TEXT,                    -- 'Case B, slot 14'
  status TEXT NOT NULL CHECK (status IN ('listed','held','sold')),
  available INTEGER NOT NULL CHECK (available IN (0,1)),
  list_price_cents INTEGER NOT NULL,
  cost_basis_cents INTEGER,
  acquired_at TEXT NOT NULL,         -- ISO
  listed_at TEXT NOT NULL,
  sold_at TEXT,
  sold_channel TEXT CHECK (sold_channel IN ('pos','online')),
  shopify_product_id TEXT, shopify_variant_id TEXT, shopify_inventory_item_id TEXT, shopify_handle TEXT
);

CREATE TABLE price_comps (
  id INTEGER PRIMARY KEY,
  card_id INTEGER NOT NULL REFERENCES cards(id),
  source TEXT NOT NULL CHECK (source IN ('tcgplayer_market','ebay_sold_sample')),
  price_cents INTEGER NOT NULL,
  observed_at TEXT NOT NULL,
  note TEXT
);

CREATE TABLE price_changes (
  id INTEGER PRIMARY KEY,
  card_id INTEGER NOT NULL REFERENCES cards(id),
  old_cents INTEGER NOT NULL, new_cents INTEGER NOT NULL,
  reason TEXT NOT NULL,
  approved_by_role TEXT NOT NULL CHECK (approved_by_role IN ('staff','manager')),
  created_at TEXT NOT NULL
);

CREATE TABLE pull_tickets (
  id INTEGER PRIMARY KEY,
  card_id INTEGER NOT NULL REFERENCES cards(id),
  order_ref TEXT NOT NULL,
  location_id TEXT NOT NULL REFERENCES locations(id),
  status TEXT NOT NULL CHECK (status IN ('open','pulled')),
  created_at TEXT NOT NULL, pulled_at TEXT
);

CREATE TABLE events (                -- append-only audit log
  id INTEGER PRIMARY KEY,
  card_id INTEGER REFERENCES cards(id),
  type TEXT NOT NULL,                -- listed | sold | sale_rejected | held | released | reprice_approved | ticket_opened | ticket_pulled
  channel TEXT NOT NULL,             -- pos | online | desk | system
  location_id TEXT REFERENCES locations(id),
  message TEXT NOT NULL,             -- human-readable line shown in the feed
  created_at TEXT NOT NULL
);
CREATE TRIGGER events_no_update BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT, 'events is append-only'); END;
CREATE TRIGGER events_no_delete BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT, 'events is append-only'); END;
```

SKU: `BT-` + 6-digit zero-padded sequence, generated inside the insert transaction. `db:reset` deletes the DB file and recreates it from `schema.sql` (do not DELETE from `events`; the triggers forbid it).

---

## 7. Domain logic (exact)

### 7.1 Card reader

Interface in `ports.ts`: `read(imagePath): Promise<CardReading>`.

```ts
type CardReading = { name: string; set_name: string; number: string; language: 'EN'|'JP';
  grader: 'PSA'|'BGS'|'CGC'|null; grade: string|null; cert_number: string|null;
  confidence: number; /* 0..1 */ source: 'claude-cli'|'claude-api'|'claude-code-session' }
```

- Preprocess: `sharp` rotate by EXIF, resize so the long edge is 1568 px, JPEG quality 85, strip metadata, write to `/tmp/sd-scan-<sha256>.jpg`.
- Cache: key = sha256 of the original file bytes; file `data/cache/readings/<sha>.json`. Always check cache first.
- **claude-cli** (default when 3.2 passed): `execFile('claude', ['-p', PROMPT, '--model', 'haiku', '--output-format', 'json', '--allowedTools', 'Read'], { cwd: os.tmpdir(), timeout: 120_000 })`. Parse stdout as JSON, take `.result`, strip code fences, `JSON.parse`, validate with zod. One retry with "Return only the JSON object." appended, then a typed error.
- PROMPT: "Read the image at <absolute path>. It is a photo of a Pokemon trading card, either raw or in a grading slab. If there is a grading label (PSA, BGS or CGC), read the card name, number, grade and certification number from the label exactly as printed. Otherwise read them from the card itself. Return only a JSON object with keys name, set_name, number, language (EN or JP), grader, grade, cert_number, confidence. Use null for anything not present. Never guess a cert number."
- **claude-api**: used only if `ANTHROPIC_API_KEY` is set. Anthropic SDK, model `claude-haiku-5-5`, image as base64, same prompt and schema. This is the production path the README describes.
- **Fallback (CLI unavailable):** you, this Claude Code session, look at each of the 4 photos now and write their readings into the cache with `source: 'claude-code-session'`. The app works from cache. Log it in NOTES.md and the final report.
- After reading, match to catalog with pokemontcg.io (7.2) by name and number; on a match store `catalog_id` and `catalog_image_url`. JP cards and 2025 promos may not match; that is expected. Show "No catalog match. Priced from eBay sold comps."

### 7.2 Price sources

- **TCGplayer market (Live)** via `https://api.pokemontcg.io/v2/cards?q=name:"<name>" number:<number>`. Verified working: card id `bw11-RC23` (Emolga) returns `tcgplayer.prices.holofoil.market`. Price = first non-null of `holofoil.market`, `normal.market`, `reverseHolofoil.market`, `1stEditionHolofoil.market`. Timeout 8 s. Cache responses at `data/cache/prices/<catalog_id>.json` with `fetched_at`. On failure use the cached file and label it `Sample data (saved <date>)`.
- **eBay sold comps (Sample data)**: `data/fixtures/ebay_sold/<slug>.json` = `{ "note": "Illustrative sample comps, not real eBay data", "comps": [{ "price": 0, "sold_at": "YYYY-MM-DD", "title": "" }] }`. 6 to 10 comps dated within the last 45 days relative to the day you run, spread plus or minus 10 to 15% around a center price. List every fixture center price in NOTES.md for a human check.
- Rule: graded cards price from eBay sold comps; raw cards price from TCGplayer market. The UI states why: "Graded cards are priced from sold slabs, not raw card prices."

### 7.3 Pricing math (`pricing.ts`, pure functions, fully tested)

```
suggestFromComps(comps, today):
  window = comps within 30 days of today; if count < 4, use 45 days
  if count >= 4: drop values outside [Q1 - 1.5*IQR, Q3 + 1.5*IQR]
  median = median of remaining
  suggested = ladder(median * (1 + STORE_MARKUP))
suggestFromMarket(market): suggested = ladder(market * (1 + STORE_MARKUP))
ladder(x): x < 50 -> nearest $1; x < 500 -> nearest $5; else nearest $10
STORE_MARKUP = 0.05   (one named, commented constant)
explanation strings (exact formats):
  "Median of 7 sold slabs in the last 30 days: $412. Store markup 5%. Rounded to $430."
  "TCGplayer market: $86.29. Store markup 5%. Rounded to $90."
```

### 7.4 Availability state machine (`availability.ts`)

States: `listed (available=1)`, `held (available=0)`, `sold (available=0)`.

- `recordSale(cardId, channel, locationId)`: inside **one `BEGIN IMMEDIATE` transaction**: `UPDATE cards SET status='sold', available=0, sold_at=?, sold_channel=? WHERE id=? AND available=1`. If `changes === 0`: write a `sale_rejected` event and return `{ ok: false, code: 'ALREADY_SOLD' }`. Otherwise write a `sold` event; for `online`, also open a pull ticket and write `ticket_opened`. After commit, call the gateway `setQuantity(card, 0)`.
- `hold(cardId)`: listed to held. `release(cardId)`: held to listed. Any other transition throws.
- Feed messages (exact patterns):
  - `Sold at West Village POS: Mega Charizard X ex PSA 9 (BT-000041). Online listing set to sold out.`
  - `Online order #1047: Mega Gengar ex PSA 9 (BT-000038). Pull from Upper West Side, Case A, slot 3.`
  - `Listed on Shopify: Mega Charizard X ex PSA 9 (BT-000041), qty 1, West Village, Case B, slot 14.`
  - `Price approved: Emolga RC23 (BT-000012), $99 to $90. Approved by staff.`
  - `Sale rejected: BT-000041 already sold.`

### 7.5 Price watch (`watch.ts`)

For every `listed` card: `days_in_stock = today - listed_at`, current suggested price (7.3), `change_pct = (suggested - list) / list`.
Flags: `market_moved` if `|change_pct| >= 0.10`; aging buckets 30+, 60+, 90+ by days. A card can have both. Sort: market_moved first by `|change_pct|` descending, then by days descending.
Approve: if `|change_pct| >= 0.15` and role is `staff`, block with "Manager approval needed for changes of 15% or more." Otherwise update the price, insert `price_changes`, call gateway `updatePrice`, write the event.

### 7.6 Roles (`roles.ts`)

A header switch Staff / Manager stored in a cookie. This is not authentication; the README says production would use Shopify staff accounts and permissions.

---

## 8. Seed data

### 8.1 The 4 real cards (team member's own collection)

| File in `demo/assets/scans/` | Name | Set / number | Lang | Grade | Cert | Pricing source |
|---|---|---|---|---|---|---|
| `mega-charizard-x-ex-mep-023-psa9.jpg` | Mega Charizard X ex | MEP Black Star Promo 023 (Ultra-Premium Collection), 2025 | EN | PSA 9 | 168056873 | eBay sold sample |
| `mega-gengar-ex-m2a-230-psa9-jp.jpg` | Mega Gengar ex | M2a 230/193, Mega Attack Rare, 2025 | JP | PSA 9 | 167704134 | eBay sold sample |
| `emolga-rc23-raw.jpg` | Emolga | Legendary Treasures RC23/RC25 (pokemontcg id `bw11-RC23`) | EN | raw | none | TCGplayer market, live |
| `tynamo-blk-113-raw.jpg` | Tynamo | Black Bolt 113/086, Illustration Rare, 2025 | EN | raw | none | TCGplayer market if matched, else eBay sold sample |

Fallback if the photos cannot be saved: use catalog images for Emolga and Tynamo and a plain slab placeholder for the two PSA cards, keep going, and make `record.ts` use the real photos automatically once the files exist. Open item: "Put the 4 photos in demo/assets/scans/ and run npm run record."

Seed rules:
- **Charizard is not seeded.** It is scanned and listed live in the video.
- Mega Gengar: listed at `UWS`, `Case A, slot 3`, 6 days in stock (gets the online order in the video).
- Emolga: listed at `WV`, `Case C, slot 2`, listed 94 days ago at $99 (the price watch example in the video).
- Tynamo: listed at `WV`, `Case C, slot 7`, 12 days in stock.

### 8.2 Filler inventory (about 32 more singles)

Real Pokemon cards that exist in pokemontcg.io; verify each with an API call during seeding and drop any that do not resolve. Mix: modern chase cards and vintage, about 60% raw and 40% graded (mostly PSA, a few BGS and CGC), across both stores. `listed_at` spread: about 60% under 30 days, 20% 30 to 60, 10% 60 to 90, 10% over 90. Make 3 to 5 cards whose comps moved 10% or more. Graded filler cards get an eBay sample fixture. Prices plausible for the card and grade; list them in NOTES.md for a human check. Use catalog images.

### 8.3 Storefront-only products (mock store)

About 8 sealed products and 3 preorders with generic names (for example "Scarlet & Violet booster box"). They only make `/store` look like a real card shop.

---

## 9. Shopify gateway

```ts
interface ShopifyGateway {
  mode: 'mock' | 'live'
  createSingle(card, priceCents, locationId): Promise<{ productId: string; variantId: string; inventoryItemId: string; handle: string }>
  setQuantity(card, qty: 0 | 1, reason: string): Promise<void>
  updatePrice(card, priceCents): Promise<void>
  storefrontUrl(card): string
}
```

`SHOPIFY_MODE=mock|live`, default `mock`.

**Mock:** writes `shopify_*` fields with ids like `gid://shopify/Product/mock-BT-000041`; handle = slug of name plus SKU. `/store` renders from the DB. Header badge "Shopify: simulated".

**Live (step 13.9 only, after the human adds `.env`):** `SHOPIFY_SHOP`, `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET`, `SHOPIFY_STOREFRONT_PASSWORD`, `SHOPIFY_API_VERSION` (latest stable; check shopify.dev).
- Token: client credentials grant. `POST https://{shop}/admin/oauth/access_token` with JSON `{ "client_id", "client_secret", "grant_type": "client_credentials" }`. Tokens last 24 hours; cache in memory, refresh 5 minutes before expiry or on 401. Works for stores in the same Shopify organization as the app (dev stores qualify).
- GraphQL: `POST https://{shop}/admin/api/{version}/graphql.json` with header `X-Shopify-Access-Token`.
- Before writing each operation, open its current reference on shopify.dev and match the exact input shape. Use `productSet` (synchronous) to create the product with one variant (sku, price, tracked inventory, quantity 1 at the location); `publications` query plus `publishablePublish` for Online Store and Point of Sale; `inventorySetQuantities` (quantity name `available`) for sold and hold; `productVariantsBulkUpdate` for price; product media from a public URL for catalog images or `stagedUploadsCreate` for photos.
- `scripts/shopify-setup.ts` (idempotent): ensure locations "West Village" and "Upper West Side" (save ids to `locations.shopify_location_id`), collections Singles, Sealed, Preorders, Memorabilia, the storefront-only products, and push all seeded singles.
- Badge: "Shopify: live, <shop>". In live mode the recording uses the real storefront (submit the storefront password form first).

---

## 10. Interface specification

### 10.1 Design system (use exactly)

```
--bg:     #141634  page background
--panel:  #1E2150  table and panel surfaces
--line:   #34386E  1px borders and dividers
--ink:    #F3F4FF  primary text
--muted:  #A7A9D6  secondary text
--orange: #FF8A3D  price stickers, primary buttons, pull now
--violet: #7C5CFF  focus rings, selection
--green:  #3DDC97  listed, success
--amber:  #FFC24B  held, aging 60+
--red:    #FF5D6C  aging 90+, rejected
```

- Type: Archivo only. Body 18px, line-height 1.5, normal width. Table text 17px. Prices and SKUs: width 75 (condensed), weight 800. Page titles 34px weight 700. Big counts 40px. No all-caps labels anywhere.
- Radius: 10px panels, 6px chips and buttons. No shadows except the toast. No gradients. No glass blur.
- Layout: left nav 220px (Inventory, Scan, Price watch, Pull tickets); main area max 1600px; right rail 420px on Inventory for the activity feed. Left-aligned content everywhere.
- Projection rule: readable at 1920x1080 from the back of a classroom. Minimum text size 15px.
- Focus: visible 2px violet ring. Respect `prefers-reduced-motion`.
- Motion only in three places: the scan steps appearing, a brief flash when a row or storefront button changes to sold out, the pull ticket toast sliding in. Nothing else animates. No fade-in on page load.

### 10.2 The one memorable element

On `/scan` the card photo is shown large (about 520px tall). When the reading arrives, thin orange callout lines draw from the photo to a field list on its right: Name, Number, Grade, Cert, Language. For slabs, the lines start at the label region (top 22% of the image); for raw cards, at the name bar and the number at the bottom. This is the centerpiece of the demo. Keep everything else on the screen quiet.

### 10.3 Components

- `PriceSticker`: condensed heavy price, orange text on a tag shape slightly lighter than the panel, with a small punched-hole circle at the left. Used for list and suggested prices.
- `StatusChip`: Listed (green), Held (amber), Sold (muted), Pull now (orange).
- `SourceTag`: small outlined tag reading Live, Sample data or Simulated.
- Days in stock: plain number colored by ramp: under 30 ink; 30 to 59 muted amber; 60 to 89 amber; 90+ red.

### 10.4 Screens

**Inventory `/`**
```
[nav] | Singles                           [Store: West Village v] [Staff | Manager] [Shopify: simulated]
      | Listed online 36   Pull tickets open 0   Need price review 7   Avg days in stock 24   [Demo data]
      | --------------------------------------------------------------------------- | Activity
      | photo  Card                        Grade  Where                Price Days Status | 13:42:07 Sold at ...
      | [img]  Mega Gengar ex 230/193 JP   PSA 9  UWS, Case A, slot 3  $210    6 Listed  | ...
```
The activity feed polls `GET /api/events?after=<lastId>` every 1000 ms and adds new lines at the top with a timestamp. Table rows poll `GET /api/cards` every 1000 ms.

**Scan `/scan`**
1. Large drop area with one button "Choose photo".
2. "Reading label" state, shown at least 1.2 s even on a cache hit.
3. Photo with callouts, editable fields, and a line "Read by Claude Haiku, confidence 0.96".
4. Price panel: source tag, comps table (date, price, listing title for eBay sample; the market price for TCGplayer), the explanation line, suggested `PriceSticker` (editable).
5. Store select and case slot input. Button "List on Shopify" with the subline "Point of Sale and Online Store, quantity 1".
Success: "Listed on Shopify" with SKU, store, slot, and a link "View on online store".

**Price watch `/watch`**
Two groups, "Market moved" and "Aging". Each row: card, days in stock, current price (muted sticker), suggested price (sticker), change percent, explanation line, buttons "Approve price" and "Skip". Blocked rows show a lock icon and "Manager approval needed for changes of 15% or more."

**Pull tickets `/tickets`**
Large rows: card photo, store, case and slot at 32px, order number, button "Mark pulled". Nav shows a count badge. On any screen, a toast appears when a ticket opens: "Pull now: Mega Gengar ex PSA 9, Upper West Side, Case A, slot 3".

**Mock storefront `/store` and `/store/[handle]`**
Must clearly read as the customer's website, not the staff tool: light background #F7F7FB, dark text. Text wordmark "Bleecker Trading" (no logo art). Nav: Singles, Sealed, Preorders, Memorabilia. Slim top bar: "Prototype built for Bleecker Trading, NYU Stern TECH-UB 1. Demo data." Product page: image, title, grade and cert, price, button "Add to cart" or disabled "Sold out". Polls the card status every 1000 ms so the button flips without reload. Footer tag "Shopify: simulated".

**POS simulator `/sim`**
Looks like a compact Shopify POS checkout summary, not a debug page: store name, one line item, total, button "Charge" (records a POS sale). A separate section "Simulate online order" with a card select and "Place order". Tagged Simulated. Not in the nav.

### 10.5 Empty and error states

- Reader failure: "Couldn't read this label. Retake the photo straight on, without glare, or enter the details." Fields stay editable.
- Price source failure: "TCGplayer is unreachable. Showing the last saved price from <date>."
- Sale rejected: the row flashes red and the feed shows the rejection line.

---

## 11. Tests and evals (required)

- `pricing.test.ts`: median odd and even, outlier removal, 30-day window falling back to 45, ladder boundaries (49.5, 50, 499, 500), explanation strings exactly as in 7.3.
- `availability.test.ts`: **two sales of the same quantity-1 card fired together (POS and online via `Promise.all`) produce exactly one `sold` and one `ALREADY_SOLD`**; card ends `sold` with available 0; both attempts are in `events`. Hold then sale is rejected. Release then sale succeeds. Updating or deleting an `events` row throws.
- `watch.test.ts`: flags and sort order; staff blocked at 15%, manager allowed.
- `reader.test.ts`: zod rejects malformed output; a cache hit never calls the CLI (mock `execFile`).
- `npm run race-demo`: prints a small table of the concurrent-sale result.
- `npm run eval:reader`: runs the real reader on the 4 photos with `--fresh` (skip cache), compares name, number, language, grader, grade and cert to 8.1, prints pass/fail per field, writes `demo/out/reader-eval.txt`. If a field fails, improve the prompt. Never hardcode answers.

---

## 12. Demo recording

### 12.1 Preparation (`npm run record` does all of it)

`db:reset`, `seed`, `prewarm` (reads all 4 photos into the reading cache and fetches all prices into the price cache), `build`, start `npm run start` in the background, wait until `http://localhost:3100` returns 200. Stop the server at the end.

### 12.2 Playwright mechanics

- `chromium.launch({ headless: true })`; `browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, recordVideo: { dir: 'demo/out/raw', size: { width: 1920, height: 1080 } } })`.
- `context.addInitScript` injects a cursor overlay: 22px white dot with a 3px navy ring, `position: fixed; z-index: 2147483647; pointer-events: none`, follows `mousemove`, shows a ripple on `mousedown`. It runs on every page, so it survives navigation. Store the last cursor position in `sessionStorage` so it reappears in place after navigation.
- `glideClick(locator)`: `boundingBox()`, `page.mouse.move(cx, cy, { steps: 28 })`, wait 180 ms, `mouse.down()`, wait 60 ms, `mouse.up()`.
- `typeSlow(locator, text)`: `pressSequentially(text, { delay: 55 })`.
- `caption(text | null)`: injects or updates a fixed lower-left label (Archivo 26px, white on navy at 85% opacity, 10px radius, 24px from edges). Re-apply after every navigation. Render two passes: with captions and without.
- One tab only; move between screens with `page.goto` or by clicking links.
- File upload: glide to "Choose photo", click it, then `setInputFiles` on the hidden input.
- Mark `t0` after the first screen is fully rendered (`await page.evaluate(() => document.fonts.ready)` plus 300 ms) and trim everything before it.
- After `context.close()`, get the file from `page.video().path()`.

### 12.3 Storyboard (target 60 s, hard maximum 70 s)

| Start (s) | Caption | Actions |
|---|---|---|
| 0 | Scan to list | Inventory visible 3 s. Glide to nav "Scan". |
| 4 | Scan to list | Click "Choose photo", load the Charizard photo. Reading label 1.2 s. Callouts draw. Hold 2.5 s on the callouts. Scroll to the price panel: eBay sample comps, explanation line, suggested price. Hold 2 s. Choose West Village, type "Case B, slot 14". Click "List on Shopify". Success state 2 s. |
| 22 | Availability guard | Click "View on online store": product page with "Add to cart". Hold 2 s. |
| 27 | Availability guard | Go to `/sim`, Charizard as the line item, click "Charge". Go back to the storefront product page: button shows "Sold out" with the flash. Hold 1.5 s. Go to Inventory: feed shows the sale line. Hold 2 s. |
| 38 | Availability guard | Go to `/sim`, place an online order for Mega Gengar. Toast appears. Go to `/tickets`, hold 1.5 s, click "Mark pulled". |
| 46 | Price watch | Go to `/watch`. Emolga row (94 days, $99, suggested from live TCGplayer market). Hold 2.5 s on the explanation. Click "Approve price". Row confirms "Price approved". |
| 56 | none | Go to Inventory. The activity feed shows every action from this run. Hold 3 s. End. |

If the live Emolga price makes the change 15% or more, switch the header role to Manager before approving (add 1.5 s). Tune hold times so the total lands between 58 and 66 s.

### 12.4 Encoding and outputs (`demo/out/`)

```
ffmpeg -y -ss <t0_seconds> -i raw/<file>.webm -c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p -r 30 -movflags +faststart -an singles-desk-demo.mp4
```

Produce:
- `singles-desk-demo.mp4` and `singles-desk-demo-captions.mp4` (under 40 MB each)
- `poster.png` (first frame)
- `timing.json` (actual start second of each storyboard row)
- `shots/01-inventory.png`, `02-scan-callouts.png`, `02b-scan-japanese.png` (a separate scan of the Gengar photo, outside the video), `03-scan-price.png`, `04-listed.png`, `05-store-live.png`, `06-sold-out.png`, `07-pull-ticket.png`, `08-price-watch.png`
- `architecture.png` (12.5)
- `reader-eval.txt`

### 12.5 Architecture diagram

`demo/architecture.html` rendered by Playwright to `demo/out/architecture.png` at 1920x1080 in the design system colors. Three zones left to right: "Bleecker's existing systems" (Shopify online store, Shopify POS, West Village and Upper West Side stores); "What we add" (Singles Desk: scan to list, availability guard, price watch, audit log in SQLite); "Data sources" (Claude Haiku reads labels; TCGplayer market prices, live; eBay sold comps, sample data in this prototype). Arrows labeled with what flows: "new product, quantity 1", "sales and stock changes", "label photo", "prices". Must be readable on a slide.

### 12.6 QA loop (mandatory)

`npm run qa`: extract one frame every 2 s from both mp4s into `demo/out/qa/`. Look at every frame with the Read tool. Check: nothing clipped or overlapping, cursor visible, captions not covering content, text readable, no stuck spinners, no layout jumps, duration in range. Fix and re-record until clean (up to 4 passes). Record the final duration in NOTES.md.

### 12.7 Committed images

Commit `demo/out/shots/*.png`, `poster.png`, `architecture.png`, `reader-eval.txt` (the README uses them). Do not commit mp4 or webm files.

---

## 13. Execution order, budgets, cut ladder

| Step | Budget | Done when |
|---|---|---|
| 13.1 Setup (3), scaffold (4), schema (6), NOTES.md | 20 min | `npm run build` passes, first commit |
| 13.2 Domain logic (7.3, 7.4, 7.5) and tests | 25 min | all tests pass |
| 13.3 Seed (8), mock gateway (9), price sources (7.2) | 20 min | `npm run seed` gives about 35 listed singles |
| 13.4 Inventory, activity feed, storefront, POS sim, tickets | 30 min | screenshots reviewed |
| 13.5 Reader (7.1), scan flow, reader eval | 30 min | `reader-eval.txt` written |
| 13.6 Price watch, roles | 15 min | screenshot reviewed |
| 13.7 Design pass: screenshot every screen, critique against section 10, remove one decorative element per screen, fix | 15 min | screenshots reviewed |
| 13.8 Recording, QA loop, outputs (12) | 35 min | QA frames clean |
| 13.8b README (14) | 10 min | committed |
| 13.9 Live Shopify | later | only when `.env` has credentials; otherwise write the code path, leave it untested, note it |

**Cut ladder if behind (cut from the top first):** the captions cut of the video; roles (approve always allowed); the `/tickets` page (keep the toast and the feed line); `architecture.png` (describe it in the README); storefront-only sealed products.
**Never cut:** scan flow with callouts, sold-out sync on the storefront, price watch approve, concurrent-sale test, the 60 s recording, README.

---

## 14. README.md

Sections in this order:
1. One-paragraph summary.
2. The problem and the diagnosis (from section 2).
3. Screenshots: inventory, scan callouts, sold out, price watch.
4. `architecture.png`.
5. "What is live, sample and simulated" table.
6. Data model: key tables and one example SQL query (aging buckets with `CASE WHEN`).
7. How the double-sale guard works: the `UPDATE ... WHERE available = 1` inside one transaction, plus the test.
8. Security: least-privilege Shopify scopes (`read_products, write_products, read_inventory, write_inventory, read_locations, read_publications, write_publications`); tokens server-side only and short-lived (24 hours); human approval on every price change with a manager threshold; append-only audit log enforced by database triggers; no customer data stored.
9. Cost per scan: about 2,000 input and 300 output tokens on Claude Haiku 5.5 at $0.10 and $0.50 per million tokens, about $0.0004 per card.
10. Tested on 4 real cards from a team member's collection (2 raw, 2 PSA slabs, one Japanese), with the eval table.
11. How to run: mock mode in 3 commands; live mode env vars.
12. Roadmap: eBay as a selling channel only after the pilot shows zero double-sales; sports cards priced from eBay sold comps; PSA cert lookup; barcode scanning.

Follow the copy rules in 1.6.

---

## 15. Final report (your last message)

Plain text, under 25 lines: repo URL or "local only"; how to run; video duration; paths of every output in `demo/out/`; reader eval results; what is live, sample and simulated; fallbacks used; open items for the human (fixture prices to check, GitHub push if needed, Shopify credentials for 13.9).
