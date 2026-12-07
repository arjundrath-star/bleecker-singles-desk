# REDESIGN.md: light retail look, live Shopify, one re-record

You built Singles Desk from BUILD_PROMPT.md (see NOTES.md for every decision so far). Keep all logic, data, tests and routes. This pass changes how it looks, connects live Shopify when credentials arrive, and re-records the video. Never ask, never wait. Log decisions in NOTES.md. Commit and push after each step.

**Hard deadline: final video by 4:30 pm ET. Check `date` at the start of every step.** If a step runs past its end time, take the next item off the cut ladder (section 7) and move on. A finished simulated video beats an unfinished live one.

---

## 1. What is wrong now

It reads as vibe coded: navy theme, orange sticker prices, crossing callout lines, everything the same weight. It must look like software a retailer pays for: Shopify admin (Polaris), Stripe Dashboard, Linear. Light, calm, card based.

Defects from the last video, all must be fixed:
- Left edge clipped on the scan screen ("ingles Desk").
- Callout lines cross; fields are not in the label's order.
- Cursor dot covers button text ("Plac●rder").
- Sticker prices and neon-on-navy palette.

---

## 2. Brand (already extracted, do not re-fetch)

From bleeckertrading.com theme `t/32` (root CSS variables and section styles, fetched 2026-12-07):
- Heading and text color: `#3F8E53` (green). Footer and content blocks: `#4C9D61`.
- Primary button: `#E62925` (red). Feature sections: `#164AA0` (blue). Page background: `#F8F1DF` (cream).

Decision: **accent = `#3F8E53`** (their identity color). Use `#2F6E40` for accent text and links (white-on-`#3F8E53` is about 4:1, fine for 15px semibold buttons, too low for small text). Do not use their red in the app: it collides with critical states. Record this in NOTES.md. No logo; text wordmark "Bleecker Trading" only.

The accent is used sparingly: active nav pill, primary buttons, links, focus rings, selected tab, the SD tile. Everything else is neutral.

---

## 3. Design tokens

Light only. Put these in `src/app/globals.css` under Tailwind v4 `@theme`, replacing the navy tokens.

```
--canvas:        #F3F4F6
--surface:       #FFFFFF
--surface-muted: #F9FAFB   table header, inputs
--border:        #E5E7EB
--text:          #111827
--text-muted:    #6B7280
--accent:        #3F8E53
--accent-strong: #2F6E40   accent text, hover
--accent-soft:   #3F8E531A
--success #16A34A / #DCFCE7   --warning #B45309 / #FEF3C7
--critical #DC2626 / #FEE2E2  --info #2563EB / #DBEAFE
```

- **Font:** Inter via `next/font/google`, replacing Archivo everywhere. Body 15px, table 14px, labels 13px medium, page title 24px semibold, stat numbers 30px semibold. Prices and counts: `tabular-nums`, weight 600, plain text. **Delete `PriceSticker.tsx`** and every use of it.
- **Radius:** cards 16px, inputs and buttons 10px, pills full.
- **Shadow:** cards `0 1px 2px rgba(16,24,40,.05), 0 1px 3px rgba(16,24,40,.08)`. Heavier only for dropdowns and toasts.
- **Spacing:** 8px grid, card padding 24px, card gap 20px, table rows 60px.
- **Icons:** `lucide-react`, 18px, stroke 1.75. Sidebar, stat tiles (36px rounded square, `--accent-soft` or matching soft status color), and buttons where it adds meaning.
- **Status pills:** soft bg, darker same-hue text, 6px dot. Listed (success), Held (warning), Sold (gray), Pull now (critical), Needs review (info).
- **Source tags:** small neutral outlined pills: "Live", "Sample data", "Simulated".
- **Motion:** 150 to 200 ms ease-out on hover and state changes only. Three meaningful moments: scan fields filling in, a soft highlight when a row or storefront button flips to Sold out, the pull ticket toast.
- **No dead UI:** no search bars, bells, avatars or menu items that do nothing.

---

## 4. Screens

**Shell.** Sidebar 248px, white, right border. Top: 32px rounded square in accent with white "SD", then "Singles Desk" (semibold) and "for Bleecker Trading" (muted 13px). Nav with icons: Inventory, Scan to list, Price watch, Pull tickets (count badge). Active item: `--accent-soft` pill, `--accent-strong` text. Sidebar bottom: small "Shopify" card, green dot and "Connected, <shop>.myshopify.com" in live mode, gray dot and "Simulated" in mock mode. Top bar: page title and one-line description left; store switcher and Staff/Manager segmented control right. Main content max 1440px, 32px padding. **Nothing clipped at 1366 to 1920 wide** (check `overflow-x` on the shell; the clip was the sidebar overlapping main).

**Inventory.** Four stat cards: Listed online, Pull tickets open, Need price review, Average days in stock. Each: icon tile, number, label, one muted sub-line computed from data ("across 2 stores", "7 over 90 days"). One "Demo data" tag at the right end of the row. Below, a 70/30 grid: left, the table card with filter tabs (All, Listed, Held, Sold, Needs review) that really filter; right, "Days in stock" (horizontal bars for the 4 aging buckets, plain SVG, real data) above "Activity" (timeline: time left, colored dot, message right, newest first, live polling as before). Columns: Card (40x56 thumbnail, name semibold, SKU and set muted below), Grade, Location ("West Village", muted "Case B, slot 14" below), Price (right), Days (right, critical color only at 90+), Status pill.

**Scan to list.**
- Step header: Photo, Details, Price and list. Current step in accent.
- Two cards side by side. Left "Photo": image on a `#0B0F19` rounded panel, 460px tall, contain-fit. Right "Card details".
- **Callouts: use numbered markers, not lines.** Rewrite `ScanCallouts.tsx`. For each field, draw a thin accent outline box on the photo around the label region it came from (from `label-band.ts`), with a 20px accent circle badge numbered 1 to N at its top-left. The matching field on the right gets the same numbered badge before its label. Number in label reading order: 1 Year/Set/Language (line 1 left), 2 Number (line 1 right), 3 Name (line 2), 4 Grade (line 2 right), 5 Cert (line 4). Fields render in that order. As each field fills (150 ms stagger), its box and badge fade in. Hovering a field brightens its box. No lines anywhere, so nothing can cross.
- Under the fields, muted: "Read by Claude Haiku. Confidence 0.97. Check the fields before listing."
- Full-width "Pricing" card: left, comps table (Sold, Price, Listing title truncated with `title` tooltip; struck rows explained in a footnote); right, "Suggested price": 30px semibold price, the explanation sentence, editable price input.
- Sticky footer action bar: Store select, "Case and slot" input, primary "List on Shopify" with subline "Point of Sale and Online Store, quantity 1". Success: green inline banner "Listed on Shopify", SKU, link "View on online store".

**Price watch.** Tabs "Market moved" and "Aging" with counts. Table: Card, Days in stock, Current, Suggested, Change (colored pill), Reason, actions "Approve price" (small primary) and "Skip" (ghost). Blocked rows: lock icon and the manager message inline.

**Pull tickets.** Cards with thumbnail, large "Upper West Side, Case A, slot 3", order number, time open, "Mark pulled".

**POS simulator.** Shopify POS feel: white, one large order summary card, green "Charge" button, separate "Online order" card, "Simulated" tag. In live mode both buttons create real orders (section 5).

**Mock storefront** (mock mode only): light and plain. Live mode uses the real Shopify storefront.

**Verify step B and C by Playwright screenshots at 1600x900 and 1366x768 of every route. View every screenshot yourself.** Fix anything clipped, overlapping, or still dark before moving on.

---

## 5. Live Shopify (start the moment `.env.local` has credentials)

The human pastes `SHOPIFY_SHOP`, `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET`, `SHOPIFY_STOREFRONT_PASSWORD`. Write them to `.env.local` (gitignored, confirm with `git check-ignore`). Never commit or echo them.

**Run this in a subagent** so the redesign keeps moving. Give it `src/lib/shopify/live.ts`, `scripts/shopify-setup.ts` and the NOTES.md open items. It reports back done or the exact error.

1. Token: `client_credentials` grant already in `live.ts`. First call `shop { name myshopifyDomain }` and print the granted scopes (`currentAppInstallation { accessScopes { handle } }`). Required: `read_products write_products read_inventory write_inventory read_locations write_locations write_files read_orders write_orders read_publications write_publications`. If any is missing, write the exact list to NOTES.md and tell the human in one line; continue with what works.
2. `npm run shopify:setup`: locations West Village and Upper West Side, collections Singles, Sealed, Preorders, Memorabilia, sealed and preorder products, all seeded singles with images, each published to Online Store and Point of Sale. Run it once on 2 products first, check them in the admin via API, then run all.
3. Sales: `orderCreate` for the card's variant, `inventoryBehaviour: DECREMENT_OBEYING_POLICY`. After the first test order, query the variant's inventory at both locations and confirm the right location went to 0. If Shopify decremented the wrong location, set quantities explicitly with `inventorySetQuantities` after the order and log it. Label in UI and feed: "Simulated POS sale, created through the Shopify Admin API".
4. Detection: poll Shopify inventory for listed cards every 2 s in **one batched `nodes(ids:)` query**; read `extensions.cost.throttleStatus` and back off if `currentlyAvailable` drops below 200. Feed line: "Shopify reports BT-000036 sold out".
5. Done when: one card lists from Scan, shows on the real storefront, sells through POS sim, the storefront shows Sold out, and the app feed logs it.
6. **If live is not done 30 minutes after credentials arrive, stop and record in simulated mode.** Log why.

---

## 6. Video

1. **Record once** at viewport **1600x900**, headless Chromium, same storyboard, 58 to 66 s. Before `t0` and off camera: log into the storefront password page in live mode, warm every route once.
2. **Cursor:** an injected macOS-style black arrow, white outline, 24px SVG, hotspot at the tip, `pointer-events: none`, top z-index. Move it so the tip lands on the target and the body trails down-right, never over the label text. Click: a 16px ring fading over 250 ms.
3. **Composite in ffmpeg to 1920x1080, 30 fps, H.264 CRF 18:**
   - Background PNG (render with Playwright from an HTML file): vertical gradient `#EEF0F4` to `#E6F0E9`.
   - Window: recording placed at x=160, y=150 (1600x900), 14px rounded corners, soft shadow, a 36px title bar above it (y=114) with three gray dots and a centered URL pill. Build the frame PNG with a transparent cutout. Overlay order: background, video, frame.
   - URL text in the pill via `drawtext` with `enable='between(t,a,b)'` from `timing.json`: `singlesdesk.app/scan`, `<shop>.myshopify.com/products/...` (real domain in live mode), and so on.
   - **No captions.** One output file: `demo/out/singles-desk-demo.mp4`. Delete any caption code path and the old captioned file.
4. **Camera zoom: optional, only if the video is done and QA'd with 10+ minutes left.** If you add it, do it in ffmpeg on the composited frame (`crop` with time expressions plus `scale`), not as a CSS transform in the page.
5. **QA loop:** extract a frame every 2 s from the video, view every frame, fix, re-record. Up to 2 passes. Check specifically: no clipping, cursor never over text, no dark-theme leftovers, URL pill text matches the screen.

---

## 7. Order and budget

Start time is when you read this. Recompute end times from `date`.

| Step | Budget | Done when |
|---|---|---|
| A. Tokens, Inter, delete PriceSticker, shell | 10 min | Shell screenshot clean at 1600x900 |
| B. Inventory, Scan with numbered markers | 20 min | Screenshots viewed, no clipping |
| C. Price watch, Pull tickets, POS sim, mock store | 10 min | Screenshots viewed |
| D. Live Shopify (subagent, parallel to B and C) | 30 min cap | One card lists and sells on the real store |
| E. Record once, composite, QA | 20 min | Video clean, 58 to 66 s |
| F. README screenshots, NOTES.md, push | 3 min | Pushed |

Cut ladder, from the top: camera zoom (already optional); the Days in stock chart; live Shopify (record simulated); the browser-frame composite (record plain at 1920x1080).
Never cut: the light redesign, numbered callouts, no clipping, the cursor fix, the QA loop.

Final message, under 15 lines: output path, video duration, live or simulated, Shopify scopes missing if any, anything the human must check.
