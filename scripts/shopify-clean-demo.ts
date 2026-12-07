/**
 * Before a live recording: deletes any Shopify product carrying the SKU the next scan will get.
 * After db:reset + seed, that SKU is free in our DB, so anything on Shopify with it is left over
 * from an earlier live recording and would make the new listing's handle collide.
 * Run after seed and shopify:setup: npx tsx scripts/shopify-clean-demo.ts
 */
import fs from "node:fs";
import path from "node:path";
import { getDb } from "../src/lib/db";
import { nextSku } from "../src/lib/ids";
import { LiveShopify } from "../src/lib/shopify/live";

for (const f of [".env.local", ".env"]) {
  const p = path.join(process.cwd(), f);
  if (fs.existsSync(p)) process.loadEnvFile(p);
}

async function main() {
  const sku = nextSku(getDb());
  const shop = new LiveShopify();
  const found = await shop.gql<{ productVariants: { nodes: { sku: string; product: { id: string; handle: string } }[] } }>(
    `query($q: String!) { productVariants(first: 10, query: $q) { nodes { sku product { id handle } } } }`,
    { q: `sku:${sku}` },
  );
  const ids = [...new Set(found.productVariants.nodes.filter((v) => v.sku === sku).map((v) => v.product.id))];
  for (const id of ids) {
    const r = await shop.gql<{ productDelete: { userErrors: { message: string }[] } }>(
      `mutation($id: ID!) { productDelete(input: { id: $id }) { userErrors { message } } }`,
      { id },
    );
    const err = r.productDelete.userErrors[0]?.message;
    console.log(`clean-demo: ${sku} ${id} ${err ? `not deleted: ${err}` : "deleted"}`);
  }
  if (!ids.length) console.log(`clean-demo: nothing on Shopify for ${sku}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
