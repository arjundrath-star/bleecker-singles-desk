import type { DB } from "./db";
import type { CardRow } from "./ports";

/** Next SKU. Call inside the insert transaction. */
export function nextSku(db: DB): string {
  const row = db
    .prepare("SELECT MAX(CAST(SUBSTR(sku, 4) AS INTEGER)) AS n FROM cards")
    .get() as { n: number | null };
  return formatSku((row.n ?? 0) + 1);
}

export function formatSku(n: number): string {
  return "BT-" + String(n).padStart(6, "0");
}

export function slugify(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function handleFor(card: Pick<CardRow, "name" | "sku">): string {
  return slugify(`${card.name} ${card.sku}`);
}

/** "Mega Charizard X ex PSA 9" for slabs, "Emolga RC23" for raw cards. */
export function cardLabel(c: Pick<CardRow, "name" | "number" | "grader" | "grade">): string {
  return c.grader ? `${c.name} ${c.grader} ${c.grade}` : `${c.name} ${c.number}`;
}

/** Number used for matching: part before the slash, no leading zeros. */
export function normalizeNumber(n: string): string {
  const head = n.replace(/^#/, "").split("/")[0].trim().toUpperCase();
  return head.replace(/^0+(?=\w)/, "");
}

export function money(cents: number): string {
  const d = cents / 100;
  return "$" + (Number.isInteger(d) ? d.toLocaleString("en-US") : d.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
}

/** Sold in the last 20 seconds: screens that open right after a sale flash it once. */
export function justSold(c: { soldAt: string | null }): boolean {
  return !!c.soldAt && Date.now() - new Date(c.soldAt).getTime() < 20_000;
}
