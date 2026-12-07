// Shared types and the two ports (card reader, Shopify gateway).

export type LocationId = "WV" | "UWS";
export type Grader = "PSA" | "BGS" | "CGC";
export type Channel = "pos" | "online";
export type Role = "staff" | "manager";

export type CardReading = {
  name: string;
  set_name: string;
  number: string;
  language: "EN" | "JP";
  grader: Grader | null;
  grade: string | null;
  cert_number: string | null;
  confidence: number; // 0..1
  source: "claude-cli" | "claude-api" | "claude-code-session";
};

export interface CardReader {
  read(imagePath: string): Promise<CardReading>;
}

export type CardRow = {
  id: number;
  sku: string;
  name: string;
  set_name: string;
  set_code: string | null;
  number: string;
  language: "EN" | "JP";
  grader: Grader | null;
  grade: string | null;
  cert_number: string | null;
  photo_path: string | null;
  catalog_image_url: string | null;
  catalog_id: string | null;
  location_id: LocationId;
  case_slot: string | null;
  status: "listed" | "held" | "sold";
  available: 0 | 1;
  list_price_cents: number;
  cost_basis_cents: number | null;
  acquired_at: string;
  listed_at: string;
  sold_at: string | null;
  sold_channel: Channel | null;
  shopify_product_id: string | null;
  shopify_variant_id: string | null;
  shopify_inventory_item_id: string | null;
  shopify_handle: string | null;
};

export type ShopifyIds = {
  productId: string;
  variantId: string;
  inventoryItemId: string;
  handle: string;
};

export interface ShopifyGateway {
  mode: "mock" | "live";
  createSingle(card: CardRow, priceCents: number, locationId: LocationId): Promise<ShopifyIds>;
  setQuantity(card: CardRow, qty: 0 | 1, reason: string): Promise<void>;
  updatePrice(card: CardRow, priceCents: number): Promise<void>;
  storefrontUrl(card: CardRow): string;
  /** Live only: record a POS sale as a real Shopify order (decrements inventory itself). */
  recordPosSale?(card: CardRow, locationId: LocationId): Promise<{ orderName: string; corrected: boolean }>;
}
