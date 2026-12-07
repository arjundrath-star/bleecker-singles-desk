// Storefront-only products. They make the mock store look like a real card shop.
// Generic names; prices are placeholders, not Bleecker's.
export const STORE_PRODUCTS: {
  handle: string;
  title: string;
  collection: "Sealed" | "Preorders" | "Memorabilia";
  priceCents: number;
  note?: string;
}[] = [
  { handle: "sv-booster-box", title: "Scarlet & Violet booster box", collection: "Sealed", priceCents: 15999 },
  { handle: "sv-elite-trainer-box", title: "Scarlet & Violet elite trainer box", collection: "Sealed", priceCents: 5499 },
  { handle: "sv-booster-bundle", title: "Scarlet & Violet booster bundle", collection: "Sealed", priceCents: 3499 },
  { handle: "151-ultra-premium", title: "151 ultra-premium collection", collection: "Sealed", priceCents: 17999 },
  { handle: "japanese-booster-box", title: "Japanese booster box", collection: "Sealed", priceCents: 8999 },
  { handle: "sv-collection-tin", title: "Scarlet & Violet collection tin", collection: "Sealed", priceCents: 2799 },
  { handle: "sv-3-pack-blister", title: "Scarlet & Violet 3-pack blister", collection: "Sealed", priceCents: 1599 },
  { handle: "sports-hobby-box", title: "Baseball hobby box", collection: "Sealed", priceCents: 24999 },
  { handle: "preorder-next-set-booster-box", title: "Next English set booster box", collection: "Preorders", priceCents: 16499, note: "Ships on release day" },
  { handle: "preorder-next-set-etb", title: "Next English set elite trainer box", collection: "Preorders", priceCents: 5999, note: "Ships on release day" },
  { handle: "preorder-japanese-high-class", title: "Japanese high class pack box", collection: "Preorders", priceCents: 9999, note: "Ships on release day" },
  { handle: "signed-photo-frame", title: "Signed framed photo, display case", collection: "Memorabilia", priceCents: 34999 },
];
