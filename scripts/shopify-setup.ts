/**
 * One-time (idempotent) setup for live Shopify mode. Run: npm run shopify:setup
 *
 * 1. Ensures locations "West Village" and "Upper West Side" exist and saves their ids into
 *    locations.shopify_location_id.
 * 2. Ensures collections Singles, Sealed, Preorders, Memorabilia exist and are on the Online Store.
 * 3. Creates the storefront-only products from src/lib/store-products.ts (skips existing handles).
 * 4. Pushes every listed or held card without a real Shopify id through LiveShopify.createSingle,
 *    writes the ids back, and sets quantity 0 for held cards.
 *
 * Untested: written without store credentials. See the header of src/lib/shopify/live.ts for the
 * doc pages checked (Admin API 2026-10). Extra scope for this script: write_locations (locationAdd).
 */
import fs from "node:fs";
import path from "node:path";
import { getDb, LOCATION_NAMES } from "../src/lib/db";
import { handleFor, slugify } from "../src/lib/ids";
import type { CardRow, LocationId } from "../src/lib/ports";
import { assertNoUserErrors, LiveShopify, money, shopDomain } from "../src/lib/shopify/live";
import { STORE_PRODUCTS } from "../src/lib/store-products";

for (const f of [".env.local", ".env"]) {
  const p = path.join(process.cwd(), f);
  if (fs.existsSync(p)) process.loadEnvFile(p);
}

const LOCATIONS: { id: LocationId; name: string; address1: string; zip: string }[] = [
  { id: "WV", name: LOCATION_NAMES.WV, address1: "96 Christopher St", zip: "10014" },
  { id: "UWS", name: LOCATION_NAMES.UWS, address1: "185 W 80th St", zip: "10024" },
];

const COLLECTIONS = ["Singles", "Sealed", "Preorders", "Memorabilia"] as const;

type UserError = { field?: string[] | null; message: string; code?: string | null };

function preflight() {
  if (process.env.SHOPIFY_MODE !== "live") {
    console.error('shopify-setup: SHOPIFY_MODE is not "live". Set SHOPIFY_MODE=live in .env.local to push to a real store.');
    process.exit(1);
  }
  const missing = ["SHOPIFY_SHOP", "SHOPIFY_CLIENT_ID", "SHOPIFY_CLIENT_SECRET"].filter((k) => !process.env[k]);
  if (missing.length) {
    console.error(`shopify-setup: missing env vars: ${missing.join(", ")}. Add them to .env.local.`);
    process.exit(1);
  }
}

async function ensureLocations(shop: LiveShopify) {
  const db = getDb();
  const data = await shop.gql<{ locations: { nodes: { id: string; name: string }[] } }>(
    `query { locations(first: 100) { nodes { id name } } }`,
  );
  for (const loc of LOCATIONS) {
    let id = data.locations.nodes.find((n) => n.name.trim().toLowerCase() === loc.name.toLowerCase())?.id;
    if (id) {
      console.log(`location ${loc.name}: exists ${id}`);
    } else {
      const res = await shop.gql<{ locationAdd: { location: { id: string } | null; userErrors: UserError[] } }>(
        `mutation locationAdd($input: LocationAddInput!) {
          locationAdd(input: $input) { location { id name } userErrors { field message code } }
        }`,
        {
          input: {
            name: loc.name,
            address: { address1: loc.address1, city: "New York", provinceCode: "NY", countryCode: "US", zip: loc.zip },
            fulfillsOnlineOrders: true,
          },
        },
      );
      assertNoUserErrors("locationAdd", res.locationAdd.userErrors);
      if (!res.locationAdd.location) throw new Error(`locationAdd returned no location for ${loc.name}`);
      id = res.locationAdd.location.id;
      console.log(`location ${loc.name}: created ${id}`);
    }
    db.prepare("UPDATE locations SET shopify_location_id = ? WHERE id = ?").run(id, loc.id);
    await ensureLocalPickup(shop, loc.name, id);
  }
}

/**
 * Locations added through locationAdd are not in any shipping profile, so Online Store counts
 * their stock as not sellable and every single shows "Sold out" (verified 2026-12-07:
 * sellableOnlineQuantity 0 with available 1). Local pickup makes a location's stock sellable
 * online. Needs the write_shipping scope; without it, print the admin fix and continue.
 */
async function ensureLocalPickup(shop: LiveShopify, name: string, id: string) {
  try {
    const res = await shop.gql<{ locationLocalPickupEnable: { userErrors: UserError[] } }>(
      `mutation pickup($s: DeliveryLocationLocalPickupEnableInput!) {
        locationLocalPickupEnable(localPickupSettings: $s) { localPickupSettings { pickupTime } userErrors { field message code } }
      }`,
      { s: { locationId: id, pickupTime: "ONE_HOUR" } },
    );
    assertNoUserErrors("locationLocalPickupEnable", res.locationLocalPickupEnable.userErrors);
    console.log(`location ${name}: local pickup on`);
  } catch (e) {
    console.warn(
      `location ${name}: could not enable local pickup (${(e as Error).message}). Online Store will show its singles as sold out ` +
        `until you add write_shipping, or in Shopify admin enable Settings > Shipping and delivery > Local pickup for ${name}.`,
    );
  }
}

async function ensureCollections(shop: LiveShopify): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const title of COLLECTIONS) {
    const handle = slugify(title);
    let id = await shop.findCollectionByHandle(handle);
    if (id) {
      console.log(`collection ${title}: exists ${id}`);
    } else {
      // No sources means a manual (custom) collection. collectionCreate(input:) is deprecated in 2026-10.
      const res = await shop.gql<{ collectionCreate: { collection: { id: string } | null; userErrors: UserError[] } }>(
        `mutation collectionCreate($collection: CollectionCreateInput!) {
          collectionCreate(collection: $collection) { collection { id handle } userErrors { field message } }
        }`,
        { collection: { title, handle } },
      );
      assertNoUserErrors("collectionCreate", res.collectionCreate.userErrors);
      if (!res.collectionCreate.collection) throw new Error(`collectionCreate returned no collection for ${title}`);
      id = res.collectionCreate.collection.id;
      shop.rememberCollection(handle, id);
      console.log(`collection ${title}: created ${id}`);
    }
    // Collections are unpublished by default. Publishing again is harmless.
    await shop.publish(id, { onlineOnly: true });
    out[title] = id;
  }
  return out;
}

async function ensureStoreProducts(shop: LiveShopify, collections: Record<string, string>) {
  const limit = Number(process.env.SETUP_LIMIT ?? 0) || Infinity;
  for (const p of STORE_PRODUCTS.slice(0, limit)) {
    const existing = await shop.findProductByHandle(p.handle);
    if (existing) {
      console.log(`store product ${p.handle}: exists ${existing.productId}`);
      continue;
    }
    const collectionId = collections[p.collection];
    const ids = await shop.productSet({
      title: p.title,
      handle: p.handle,
      productType: p.collection,
      tags: [p.collection.toLowerCase(), "storefront-only"],
      status: "ACTIVE",
      ...(p.note ? { descriptionHtml: `<p>${escapeHtml(p.note)}</p>` } : {}),
      productOptions: [{ name: "Title", position: 1, values: [{ name: "Default Title" }] }],
      variants: [
        {
          optionValues: [{ optionName: "Title", name: "Default Title" }],
          price: money(p.priceCents),
          // Storefront-only demo stock: not tracked, so it never sells out.
          inventoryItem: { tracked: false },
        },
      ],
      ...(collectionId ? { collections: [collectionId] } : {}),
    });
    await shop.publish(ids.productId, { onlineOnly: true });
    console.log(`store product ${p.handle}: created ${ids.productId}`);
  }
}

function needsPush(card: CardRow): boolean {
  return !card.shopify_product_id || card.shopify_product_id.startsWith("gid://shopify/Product/mock-");
}

async function pushCards(shop: LiveShopify) {
  const db = getDb();
  const limit = Number(process.env.SETUP_LIMIT ?? 0) || Infinity;
  const cards = (db.prepare("SELECT * FROM cards WHERE status IN ('listed','held') ORDER BY id").all() as CardRow[])
    .filter(needsPush)
    .slice(0, limit);
  console.log(`cards to push: ${cards.length}`);
  const save = db.prepare(
    `UPDATE cards SET shopify_product_id = ?, shopify_variant_id = ?, shopify_inventory_item_id = ?, shopify_handle = ?
     WHERE id = ?`,
  );
  let ok = 0;
  const failed: string[] = [];
  for (const card of cards) {
    try {
      // A previous run may have created the product but died before the DB write.
      const handle = handleFor(card);
      const ids =
        (await shop.findProductByHandle(handle)) ?? (await shop.createSingle(card, card.list_price_cents, card.location_id));
      save.run(ids.productId, ids.variantId, ids.inventoryItemId, ids.handle, card.id);
      const pushed: CardRow = {
        ...card,
        shopify_product_id: ids.productId,
        shopify_variant_id: ids.variantId,
        shopify_inventory_item_id: ids.inventoryItemId,
        shopify_handle: ids.handle,
      };
      await shop.setQuantity(pushed, card.status === "held" ? 0 : 1, card.status === "held" ? "held at setup" : "listed at setup");
      ok++;
      console.log(`card ${card.sku}: ${ids.productId} ${card.status === "held" ? "(qty 0, held)" : "(qty 1)"}`);
    } catch (e) {
      failed.push(card.sku);
      console.error(`card ${card.sku}: FAILED ${(e as Error).message}`);
    }
  }
  console.log(`cards pushed: ${ok}, failed: ${failed.length}${failed.length ? ` (${failed.join(", ")})` : ""}`);
  if (failed.length) process.exitCode = 1;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

async function main() {
  preflight();
  const shop = new LiveShopify();
  console.log(`Shopify setup for ${shopDomain()} (Admin API ${shop.apiVersion()})`);
  await ensureLocations(shop);
  const collections = await ensureCollections(shop);
  await ensureStoreProducts(shop, collections);
  await pushCards(shop);
  console.log("done");
}

main().catch((e) => {
  console.error(`shopify-setup failed: ${(e as Error).message}`);
  process.exit(1);
});
