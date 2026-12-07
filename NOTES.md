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

- Reader: none. The Claude Code CLI path (`claude -p --model haiku`) works; no `claude-code-session` readings were needed.
- pokemontcg.io: retries plus committed cache (see audit 1). Seed needed up to 12 attempts for some cards.
- Playwright `--with-deps` worked (passwordless sudo).

## Build log

- Reader eval, fresh reads: 24 of 24 fields. First pass failed on the Gengar slab because Haiku returned `confidence` as a string; fixed by stating the type in the prompt and accepting numeric strings in the zod schema. Readings are normalized from label capitals (`MEGA CHARIZARD X ex`) to card capitalization.
- Callout anchors on slabs come from a pixel scan for the red PSA label frame (`src/lib/label-band.ts`), not a model. Raw cards use fixed name bar and number anchors.
- Pages that open right after a sale (storefront product page, inventory) flash the sold row or button once if the card sold in the last 20 seconds. This is how the recording shows the flash with one tab: the spec asks to navigate back to the storefront after the POS sale.
- `claude-api.ts` sets `max_tokens: 4000` and `effort: low`: Haiku 5.5 thinks by default and thinking counts toward `max_tokens`, so a small cap would cut off the JSON. That path is untested (no API key on this machine).
- Recording: `page.goto` waits for `load`, not `networkidle`, because every screen polls once a second.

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

## Recording

- Final durations: `singles-desk-demo.mp4` 63.1 s, `singles-desk-demo-captions.mp4` 58.8 s (both passes drive the same storyboard; timing varies by about 4 s with machine load). Row start times in `demo/out/timing.json`.
- QA: 3 recording passes. Fixed after review: cursor parked on key text (explanation line, sold chip), all-caps set name from the label, about 7 s of dead time from waiting on network idle, a faint border on the caption box.
- Design pass removals: the violet bar on the active nav item (the fill already marks it) and the location tagline in the storefront header (the footer lists both addresses).

## Open items

- Check the fixture center prices above against real eBay sold listings before showing numbers as anything but samples.
- Shopify live mode (13.9): code written and typechecked against the 2026-10 Admin API docs, not run. Needs `.env.local` credentials. Setup also needs `write_locations` (locationAdd) and `write_files` (local photo upload) on top of the documented scopes.

## Redesign pass (REDESIGN.md), 2026-12-07

Started 3:43 pm ET against a 4:30 pm deadline. The plan's budgets add up to 63 minutes, so the cut ladder applied from the start: no camera zoom. Captions were cut by Arjun mid-pass: one uncaptioned video only, and the caption code path and captioned file are deleted.

Decisions:

1. **Accent `#3F8E53`** (Bleecker's identity green), `#2F6E40` for accent text and hover. Their red `#E62925` is not used: it collides with critical states. No logo, text wordmark only.
2. **Tokens.** New light tokens live in `globals.css`. The old names (`--bg`, `--panel`, `--orange` and so on) are kept as aliases of the new tokens so no component can fall back to navy. Archivo is replaced by Inter. `PriceSticker.tsx` is deleted; prices use `Price.tsx` (tabular, weight 600, plain).
3. **Numbered callouts.** `label-band.ts` only finds the top and bottom of the red PSA frame, not individual fields, so the five boxes are fixed slices of that band in label reading order (1 set and language, 2 number, 3 name, 4 grade, 5 cert). On the full photo the label is about 50 px tall and five badges overlapped, so the Photo card shows a 2x enlarged strip of the label with the boxes, and the badges sit outside the label edge (left boxes left, right boxes right). The full photo below gets one outline around the label. Raw cards keep boxes on the full photo (name, number). No lines anywhere.
4. **Inventory "Needs review"** uses the same `computeWatch` set as Price watch, and listed cards in it show the Needs review pill.
5. **Price watch "Aging" tab** holds Emolga in the demo (a 9% change, not a market move), so the recorder clicks the Aging tab first.
6. **Cursor targeting.** The arrow tip lands in the lower right of each target (86% across, 82% down) so the body trails off the label text.
7. **Dev indicator** turned off in `next.config.ts` so it never shows in screenshots.
8. **Two dev servers.** Next 16 refuses a second `next dev` in the same folder. The live Shopify agent used `SD_DB_PATH` pointing at a scratch copy so its test sale did not touch `data/singles.db`.

## Live Shopify (step D)

- Shop: Bleecker Trading (Demo). All 11 required scopes granted.
- Works through the Admin API: token, setup (2 locations, 4 collections, 13 sealed/preorder products, 35 singles with images, published to Online Store and POS), listing from the Scan route, POS sale as a real order (`orderCreate`, decremented the right location, checked after every order), batched `nodes(ids:)` inventory poll with throttle backoff. The Point of Sale publish was silently failing before (channel name not recognized); fixed.
- **Blocked:** the real storefront shows every single as Sold out while the Admin API shows 1 available. The two stores were created through the API and are not in local pickup or a shipping profile, so the Online Store does not count their stock. Turning on local pickup through the API needs `write_shipping` (not granted). `locationEdit fulfillsOnlineOrders: true` changed nothing (already true). Delivery profiles cannot be read without shipping scopes.
- **Fix (either):** Shopify admin > Settings > Shipping and delivery > Local pickup, turn on for West Village and Upper West Side. Or grant `write_shipping` and rerun `npm run shopify:setup`, which enables pickup itself.
- The 4:27 pm video was recorded in simulated mode because of this.
- **Resolved 2026-12-07 evening:** Arjun turned on local pickup for both stores in Shopify admin. Confirmed by fetching the real product pages (Emolga, West Village, and Mega Gengar, Upper West Side, both `available: true`, Add to cart).

## Live video (final)

- `demo/out/singles-desk-demo.mp4`, 58.9 s, 1920x1080, recorded against the real store x1g0gf-tu.myshopify.com. The scan lists BT-000036 to Shopify, the real storefront shows Add to cart, the POS sale creates a real order, the real storefront shows Sold out, and the feed logs "Shopify reports BT-000036 sold out".
- Recorder flow in live mode: db:reset, seed and prewarm run with `SHOPIFY_MODE=mock` (seeding live would push before locations are linked), then `shopify:setup` links every seeded card to its Shopify product by handle and resets quantities, then `scripts/shopify-clean-demo.ts` deletes any Shopify product with the next scan's SKU left by an earlier live recording. The storefront password page is filled off camera before t0.
- **Jump cut.** Shopify's storefront took about 20 s after the order to show Sold out. The raw pass was 76.6 s, so 32.0 s to 49.55 s is cut: the video goes from the Charged confirmation (held about 5 s) straight to the storefront showing Sold out. Nothing else is edited.
- **URL pill timing.** The Shopify storefront's `load` event fires about 0.8 s after first paint, so the pill lagged. The recorder now times full-page navigations to `domcontentloaded`. For this pass the saved `demo/out/composite/recording.json` marks were moved to the observed paint times and re-composited with `--composite-only`, then cut. Every switch was checked frame by frame.
- `setup.ts` still prints "could not enable local pickup" (no `write_shipping`); expected, since pickup is on in admin.
- The sticky sidebar was broken by `overflow-x: hidden` on the shell (it made the shell a scroll container); now `overflow-x: clip`.

## Page-only crop (Arjun, 2026-12-07)

- The video sits inside a slide, so it is now the page and nothing else. The browser frame, URL pill and gradient backdrop are gone. The 1600x900 page recording is scaled 1.2x to fill 1920x1080. This overrides REDESIGN.md section 6's browser frame.
- Same take, same cut, same timing: 1768 frames, 58.9 s. Checked against the framed version's page area frame by frame (avg PSNR 42.6 dB, the remaining difference is re-encode and scale). Only frame 0 differs: the framed video showed one frame of backdrop before first paint, the new one clones frame 1 so it opens on the page.
- The jump cut now lives in the recorder: `recording.json` takes `cut: [start, end]` and `--composite-only` applies it. The frame PNG code is deleted. The framed version is not reproducible from the repo anymore; a copy was kept outside it.
