/**
 * Live Shopify gateway (Admin GraphQL API). Untested: written without store credentials.
 *
 * API version: 2026-10 (latest stable on shopify.dev as of 2026-12-07; override with SHOPIFY_API_VERSION).
 *
 * Docs checked (all at /docs/api/admin-graphql/latest, which resolved to 2026-10):
 *   https://shopify.dev/docs/api/usage/versioning
 *   https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens/client-credentials-grant
 *   https://github.com/Shopify/example-auth--client-credentials-grant (node/index.js: form-urlencoded body)
 *   .../mutations/productSet, .../input-objects/ProductSetInput, ProductVariantSetInput,
 *     ProductSetInventoryInput, InventoryItemInput, FileSetInput
 *   .../mutations/inventorySetQuantities, .../input-objects/InventoryQuantityInput
 *     (2026-04+: @idempotent(key) is required and every quantity must carry changeFromQuantity,
 *      null skips the compare-and-swap check; compareQuantity and ignoreCompareQuantity are gone)
 *   .../mutations/productVariantsBulkUpdate, .../input-objects/ProductVariantsBulkInput
 *   .../mutations/publishablePublish, .../queries/publications, .../objects/Publication
 *   .../mutations/stagedUploadsCreate, https://shopify.dev/docs/apps/build/online-store/product-media
 *   .../queries/productByIdentifier, .../queries/locations, .../queries/collections
 *   .../mutations/locationAdd, .../mutations/collectionCreate, .../input-objects/CollectionCreateInput
 *
 * Not fully verified:
 *   - Publication.name is deprecated and the docs do not say how to tell Online Store from Point of Sale.
 *     We match on catalog.title, falling back to the deprecated name. Check on first run.
 *   - productSet files[].originalSource set to a staged upload resourceUrl (docs confirm this for
 *     fileCreate and productUpdate media; for productSet they only say "a source URL").
 *   - Image staged upload via PUT with parameters as headers (docs show it as a curl example only).
 *   - Default single variant via option "Title" / value "Default Title" (Shopify convention, not
 *     spelled out on the productSet page).
 *   - Token request: the task spec says JSON; Shopify's official example posts form-urlencoded.
 *     We send form-urlencoded, which the OAuth endpoint accepts.
 *
 * Scopes used: read_products, write_products, read_inventory, write_inventory, read_locations,
 * read_publications, write_publications. Local photo upload (stagedUploadsCreate) also needs
 * write_files. scripts/shopify-setup.ts also needs write_locations (locationAdd).
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDb, repoRoot } from "../db";
import { cardLabel, handleFor } from "../ids";
import type { CardRow, LocationId, ShopifyGateway, ShopifyIds } from "../ports";

export const DEFAULT_API_VERSION = "2026-10";

type Token = { value: string; expiresAt: number };
type GqlError = { message: string; extensions?: { code?: string } };
type UserError = { field?: string[] | null; message: string; code?: string | null };

const REFRESH_MARGIN_MS = 5 * 60 * 1000;

export function shopDomain(): string {
  const raw = (process.env.SHOPIFY_SHOP ?? "").trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!raw) throw new Error("SHOPIFY_SHOP is not set");
  return raw.includes(".") ? raw : `${raw}.myshopify.com`;
}

export function money(cents: number): string {
  return (cents / 100).toFixed(2);
}

function mimeFor(file: string): string {
  const ext = path.extname(file).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".heic") return "image/heic";
  return "image/jpeg";
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Throw if a payload carries userErrors. */
export function assertNoUserErrors(op: string, errs: UserError[] | undefined | null) {
  if (errs && errs.length > 0) {
    const msg = errs.map((e) => `${e.field?.join(".") ?? "?"}: ${e.message}${e.code ? ` (${e.code})` : ""}`).join("; ");
    throw new Error(`Shopify ${op} failed: ${msg}`);
  }
}

const PRODUCT_SET = /* GraphQL */ `
  mutation productSet($input: ProductSetInput!, $synchronous: Boolean!) {
    productSet(synchronous: $synchronous, input: $input) {
      product {
        id
        handle
        variants(first: 1) { nodes { id sku inventoryItem { id } } }
      }
      userErrors { field message code }
    }
  }
`;

const PUBLICATIONS = /* GraphQL */ `
  query publications {
    publications(first: 50) {
      nodes { id name catalog { title } }
    }
  }
`;

const PUBLISHABLE_PUBLISH = /* GraphQL */ `
  mutation publishablePublish($id: ID!, $input: [PublicationInput!]!) {
    publishablePublish(id: $id, input: $input) {
      userErrors { field message }
    }
  }
`;

const INVENTORY_SET = /* GraphQL */ `
  mutation inventorySetQuantities($input: InventorySetQuantitiesInput!, $idempotencyKey: String!) {
    inventorySetQuantities(input: $input) @idempotent(key: $idempotencyKey) {
      inventoryAdjustmentGroup { reason changes { name delta quantityAfterChange } }
      userErrors { field message code }
    }
  }
`;

const VARIANTS_BULK_UPDATE = /* GraphQL */ `
  mutation productVariantsBulkUpdate($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
    productVariantsBulkUpdate(productId: $productId, variants: $variants) {
      productVariants { id price }
      userErrors { field message }
    }
  }
`;

const STAGED_UPLOADS_CREATE = /* GraphQL */ `
  mutation stagedUploadsCreate($input: [StagedUploadInput!]!) {
    stagedUploadsCreate(input: $input) {
      stagedTargets { url resourceUrl parameters { name value } }
      userErrors { field message }
    }
  }
`;

const PRODUCT_BY_HANDLE = /* GraphQL */ `
  query productByHandle($identifier: ProductIdentifierInput!) {
    product: productByIdentifier(identifier: $identifier) {
      id
      handle
      variants(first: 1) { nodes { id sku inventoryItem { id } } }
    }
  }
`;

const COLLECTION_BY_HANDLE = /* GraphQL */ `
  query collectionByHandle($q: String!) {
    collections(first: 5, query: $q) { nodes { id title handle } }
  }
`;

type ProductNode = {
  id: string;
  handle: string;
  variants: { nodes: { id: string; sku: string | null; inventoryItem: { id: string } }[] };
};

export type FileInput = { originalSource: string; alt?: string; contentType?: "IMAGE"; filename?: string };

export class LiveShopify implements ShopifyGateway {
  mode = "live" as const;

  private token: Token | null = null;
  private tokenPromise: Promise<string> | null = null;
  private publicationIds: { onlineStore?: string; pos?: string } | null = null;
  private collectionIds = new Map<string, string | null>();

  // ---------- transport ----------

  apiVersion(): string {
    return process.env.SHOPIFY_API_VERSION || DEFAULT_API_VERSION;
  }

  private async fetchToken(): Promise<string> {
    const clientId = process.env.SHOPIFY_CLIENT_ID;
    const clientSecret = process.env.SHOPIFY_CLIENT_SECRET;
    if (!clientId || !clientSecret) throw new Error("SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET must be set");
    const res = await fetch(`https://${shopDomain()}/admin/oauth/access_token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({ grant_type: "client_credentials", client_id: clientId, client_secret: clientSecret }),
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`Shopify token request failed: HTTP ${res.status} ${text.slice(0, 300)}`);
    }
    let body: { access_token?: string; expires_in?: number };
    try {
      body = JSON.parse(text);
    } catch {
      throw new Error(`Shopify token response was not JSON: ${text.slice(0, 200)}`);
    }
    if (!body.access_token) throw new Error(`Shopify token response had no access_token: ${text.slice(0, 200)}`);
    const ttlMs = (body.expires_in ?? 86399) * 1000;
    this.token = { value: body.access_token, expiresAt: Date.now() + ttlMs };
    return body.access_token;
  }

  /** Cached token, refreshed 5 minutes before expiry. Concurrent callers share one request. */
  async accessToken(force = false): Promise<string> {
    if (!force && this.token && Date.now() < this.token.expiresAt - REFRESH_MARGIN_MS) return this.token.value;
    if (!this.tokenPromise) {
      this.token = null;
      this.tokenPromise = this.fetchToken().finally(() => {
        this.tokenPromise = null;
      });
    }
    return this.tokenPromise;
  }

  /**
   * POST a GraphQL operation. Retries once on 401 with a fresh token and up to 3 times when
   * throttled. Throws on HTTP errors and on top-level `errors`. Callers check userErrors.
   */
  async gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    const url = `https://${shopDomain()}/admin/api/${this.apiVersion()}/graphql.json`;
    let refreshed = false;
    for (let attempt = 0; ; attempt++) {
      const token = await this.accessToken();
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", "X-Shopify-Access-Token": token },
        body: JSON.stringify({ query, variables }),
      });
      if (res.status === 401 && !refreshed) {
        refreshed = true;
        await this.accessToken(true);
        continue;
      }
      if (res.status === 429 && attempt < 3) {
        await sleep(Number(res.headers.get("retry-after") ?? "1") * 1000 || 1000);
        continue;
      }
      const text = await res.text();
      if (!res.ok) throw new Error(`Shopify GraphQL HTTP ${res.status}: ${text.slice(0, 500)}`);
      let body: { data?: T; errors?: GqlError[] };
      try {
        body = JSON.parse(text);
      } catch {
        throw new Error(`Shopify GraphQL response was not JSON: ${text.slice(0, 200)}`);
      }
      if (body.errors && body.errors.length > 0) {
        if (body.errors.some((e) => e.extensions?.code === "THROTTLED") && attempt < 3) {
          await sleep(1000 * (attempt + 1));
          continue;
        }
        throw new Error(`Shopify GraphQL error: ${body.errors.map((e) => e.message).join("; ")}`);
      }
      if (!body.data) throw new Error("Shopify GraphQL response had no data");
      return body.data;
    }
  }

  // ---------- helpers shared with scripts/shopify-setup.ts ----------

  /** Shopify location gid for one of our locations, from locations.shopify_location_id. */
  shopifyLocationId(locationId: LocationId): string {
    const row = getDb().prepare("SELECT shopify_location_id FROM locations WHERE id = ?").get(locationId) as
      | { shopify_location_id: string | null }
      | undefined;
    if (!row?.shopify_location_id) {
      throw new Error(`No Shopify location id for ${locationId}. Run: npm run shopify:setup`);
    }
    return row.shopify_location_id;
  }

  async publicationIdsFor(): Promise<{ onlineStore?: string; pos?: string }> {
    if (this.publicationIds) return this.publicationIds;
    const data = await this.gql<{ publications: { nodes: { id: string; name: string | null; catalog: { title: string | null } | null }[] } }>(
      PUBLICATIONS,
    );
    const ids: { onlineStore?: string; pos?: string } = {};
    for (const p of data.publications.nodes) {
      const label = (p.catalog?.title ?? p.name ?? "").toLowerCase();
      if (!ids.onlineStore && label === "online store") ids.onlineStore = p.id;
      if (!ids.pos && label === "point of sale") ids.pos = p.id;
    }
    this.publicationIds = ids;
    return ids;
  }

  /** Publish a product or collection to Online Store and, unless onlineOnly, Point of Sale. */
  async publish(resourceId: string, opts: { onlineOnly?: boolean } = {}): Promise<void> {
    const ids = await this.publicationIdsFor();
    const input: { publicationId: string }[] = [];
    if (ids.onlineStore) input.push({ publicationId: ids.onlineStore });
    else console.warn("[shopify] Online Store publication not found; is the Online Store channel installed?");
    if (!opts.onlineOnly) {
      if (ids.pos) input.push({ publicationId: ids.pos });
      else console.warn("[shopify] Point of Sale publication not found; is the POS channel installed?");
    }
    if (input.length === 0) return;
    const data = await this.gql<{ publishablePublish: { userErrors: UserError[] } }>(PUBLISHABLE_PUBLISH, {
      id: resourceId,
      input,
    });
    assertNoUserErrors("publishablePublish", data.publishablePublish.userErrors);
  }

  async findProductByHandle(handle: string): Promise<ShopifyIds | null> {
    const data = await this.gql<{ product: ProductNode | null }>(PRODUCT_BY_HANDLE, { identifier: { handle } });
    return data.product ? toIds(data.product) : null;
  }

  /** Collection gid by handle, cached. Null when it does not exist. */
  async findCollectionByHandle(handle: string): Promise<string | null> {
    if (this.collectionIds.has(handle)) return this.collectionIds.get(handle) ?? null;
    const data = await this.gql<{ collections: { nodes: { id: string; handle: string }[] } }>(COLLECTION_BY_HANDLE, {
      q: `handle:${handle}`,
    });
    const hit = data.collections.nodes.find((c) => c.handle === handle);
    if (hit) this.collectionIds.set(handle, hit.id);
    return hit?.id ?? null;
  }

  rememberCollection(handle: string, id: string) {
    this.collectionIds.set(handle, id);
  }

  /** Run productSet synchronously and return the ids of its single variant. */
  async productSet(input: Record<string, unknown>): Promise<ShopifyIds> {
    const data = await this.gql<{ productSet: { product: ProductNode | null; userErrors: UserError[] } }>(PRODUCT_SET, {
      input,
      synchronous: true,
    });
    assertNoUserErrors("productSet", data.productSet.userErrors);
    if (!data.productSet.product) throw new Error("Shopify productSet returned no product");
    return toIds(data.productSet.product);
  }

  /**
   * Upload a local image through a staged upload and return a URL usable as originalSource.
   * Images use PUT with the returned parameters as headers (shopify.dev product-media guide).
   * Needs the write_files scope.
   */
  async stageLocalImage(file: string): Promise<string> {
    const filename = path.basename(file);
    const mimeType = mimeFor(file);
    const bytes = fs.readFileSync(file);
    const data = await this.gql<{
      stagedUploadsCreate: {
        stagedTargets: { url: string | null; resourceUrl: string | null; parameters: { name: string; value: string }[] }[];
        userErrors: UserError[];
      };
    }>(STAGED_UPLOADS_CREATE, {
      input: [{ resource: "IMAGE", filename, mimeType, httpMethod: "PUT", fileSize: String(bytes.length) }],
    });
    assertNoUserErrors("stagedUploadsCreate", data.stagedUploadsCreate.userErrors);
    const target = data.stagedUploadsCreate.stagedTargets[0];
    if (!target?.url || !target.resourceUrl) throw new Error("Shopify stagedUploadsCreate returned no target");
    const headers: Record<string, string> = { "Content-Type": mimeType };
    for (const p of target.parameters) headers[p.name] = p.value;
    const put = await fetch(target.url, { method: "PUT", headers, body: bytes });
    if (!put.ok) throw new Error(`Staged upload PUT failed: HTTP ${put.status} ${(await put.text()).slice(0, 300)}`);
    return target.resourceUrl;
  }

  private async mediaFor(card: CardRow): Promise<FileInput[]> {
    const alt = cardLabel(card);
    if (card.catalog_image_url) {
      return [{ originalSource: card.catalog_image_url, alt, contentType: "IMAGE" }];
    }
    if (card.photo_path) {
      const file = path.resolve(repoRoot(), card.photo_path);
      if (fs.existsSync(file)) {
        try {
          return [{ originalSource: await this.stageLocalImage(file), alt, contentType: "IMAGE", filename: path.basename(file) }];
        } catch (e) {
          // A missing photo should not block the listing.
          console.warn(`[shopify] photo upload failed for ${card.sku}: ${(e as Error).message}`);
        }
      }
    }
    return [];
  }

  // ---------- ShopifyGateway ----------

  async createSingle(card: CardRow, priceCents: number, locationId: LocationId): Promise<ShopifyIds> {
    const shopifyLocationId = this.shopifyLocationId(locationId);
    const singles = await this.findCollectionByHandle("singles");
    const files = await this.mediaFor(card);

    const descriptionParts = [
      `${card.set_name} ${card.number}`,
      card.language === "JP" ? "Japanese" : "English",
      card.grader ? `${card.grader} ${card.grade}${card.cert_number ? `, cert ${card.cert_number}` : ""}` : "Raw",
    ];

    const input: Record<string, unknown> = {
      title: cardLabel(card),
      handle: handleFor(card),
      productType: "Single",
      tags: ["single", card.grader ? "graded" : "raw", card.language === "JP" ? "japanese" : "english"],
      status: "ACTIVE",
      descriptionHtml: `<p>${escapeHtml(descriptionParts.join(". "))}.</p><p>One of one. SKU ${escapeHtml(card.sku)}.</p>`,
      productOptions: [{ name: "Title", position: 1, values: [{ name: "Default Title" }] }],
      variants: [
        {
          optionValues: [{ optionName: "Title", name: "Default Title" }],
          sku: card.sku,
          price: money(priceCents),
          inventoryPolicy: "DENY",
          inventoryItem: { tracked: true, requiresShipping: true },
          inventoryQuantities: [{ locationId: shopifyLocationId, name: "available", quantity: 1 }],
          ...(files[0] ? { file: files[0] } : {}),
        },
      ],
      ...(files.length ? { files } : {}),
      ...(singles ? { collections: [singles] } : {}),
    };

    const ids = await this.productSet(input);
    await this.publish(ids.productId);
    return ids;
  }

  async setQuantity(card: CardRow, qty: 0 | 1, reason: string): Promise<void> {
    if (!card.shopify_inventory_item_id) throw new Error(`Card ${card.sku} has no Shopify inventory item id`);
    const locationId = this.shopifyLocationId(card.location_id);
    const data = await this.gql<{ inventorySetQuantities: { userErrors: UserError[] } }>(INVENTORY_SET, {
      idempotencyKey: randomUUID(),
      input: {
        name: "available",
        // Shopify only accepts its own reason codes, so ours goes in the reference URI.
        reason: "correction",
        referenceDocumentUri: `bleecker-singles-desk://card/${encodeURIComponent(card.sku)}?reason=${encodeURIComponent(reason)}`,
        quantities: [
          {
            inventoryItemId: card.shopify_inventory_item_id,
            locationId,
            quantity: qty,
            // Our DB is the source of truth for singles, so skip Shopify's compare-and-swap check.
            changeFromQuantity: null,
          },
        ],
      },
    });
    assertNoUserErrors("inventorySetQuantities", data.inventorySetQuantities.userErrors);
  }

  async updatePrice(card: CardRow, priceCents: number): Promise<void> {
    if (!card.shopify_product_id || !card.shopify_variant_id) {
      throw new Error(`Card ${card.sku} has no Shopify product or variant id`);
    }
    const data = await this.gql<{ productVariantsBulkUpdate: { userErrors: UserError[] } }>(VARIANTS_BULK_UPDATE, {
      productId: card.shopify_product_id,
      variants: [{ id: card.shopify_variant_id, price: money(priceCents) }],
    });
    assertNoUserErrors("productVariantsBulkUpdate", data.productVariantsBulkUpdate.userErrors);
  }

  storefrontUrl(card: CardRow): string {
    let shop: string;
    try {
      shop = shopDomain();
    } catch {
      shop = process.env.SHOPIFY_SHOP ?? "";
    }
    return `https://${shop}/products/${card.shopify_handle ?? handleFor(card)}`;
  }
}

function toIds(p: ProductNode): ShopifyIds {
  const v = p.variants.nodes[0];
  if (!v) throw new Error(`Shopify product ${p.id} has no variants`);
  return { productId: p.id, variantId: v.id, inventoryItemId: v.inventoryItem.id, handle: p.handle };
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
