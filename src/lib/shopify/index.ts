import type { ShopifyGateway } from "../ports";
import { MockShopify } from "./mock";
import { LiveShopify } from "./live";

const g = globalThis as unknown as { __sdShopify?: ShopifyGateway };

export function shopifyMode(): "mock" | "live" {
  return process.env.SHOPIFY_MODE === "live" ? "live" : "mock";
}

export function getGateway(): ShopifyGateway {
  if (!g.__sdShopify) {
    if (shopifyMode() === "live") {
      const live = new LiveShopify();
      if (process.env.SHOPIFY_POLL !== "0") live.startInventoryPoll();
      g.__sdShopify = live;
    } else {
      g.__sdShopify = new MockShopify();
    }
  }
  return g.__sdShopify;
}

export function setGateway(gw: ShopifyGateway) {
  g.__sdShopify = gw;
}

export function shopifyBadge(): string {
  return shopifyMode() === "live" ? `Shopify: live, ${process.env.SHOPIFY_SHOP ?? ""}` : "Shopify: simulated";
}
