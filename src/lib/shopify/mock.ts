import { handleFor } from "../ids";
import type { CardRow, LocationId, ShopifyGateway, ShopifyIds } from "../ports";

/**
 * Mock gateway. Produces Shopify-shaped ids and stores nothing outside our DB.
 * The mock storefront at /store renders straight from the DB, so a quantity
 * change is visible there as soon as our transaction commits.
 */
export class MockShopify implements ShopifyGateway {
  mode = "mock" as const;

  async createSingle(card: CardRow, _priceCents: number, _locationId: LocationId): Promise<ShopifyIds> {
    return {
      productId: `gid://shopify/Product/mock-${card.sku}`,
      variantId: `gid://shopify/ProductVariant/mock-${card.sku}`,
      inventoryItemId: `gid://shopify/InventoryItem/mock-${card.sku}`,
      handle: handleFor(card),
    };
  }

  async setQuantity(_card: CardRow, _qty: 0 | 1, _reason: string): Promise<void> {}

  async updatePrice(_card: CardRow, _priceCents: number): Promise<void> {}

  storefrontUrl(card: CardRow): string {
    return `/store/${card.shopify_handle ?? handleFor(card)}`;
  }
}
