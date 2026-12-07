import { cookies } from "next/headers";
import { getDb } from "./db";
import { parseRole, ROLE_COOKIE, STORE_COOKIE } from "./roles";
import { shopifyBadge, shopifyMode } from "./shopify";

export function shopDomain(): string {
  const s = (process.env.SHOPIFY_SHOP ?? "").replace(/^https?:\/\//, "").replace(/\/$/, "");
  if (!s) return "";
  return s.includes(".") ? s : `${s}.myshopify.com`;
}

/** Server-side props shared by every staff screen. */
export async function shellProps() {
  const jar = await cookies();
  const s = jar.get(STORE_COOKIE)?.value;
  const store = (s === "WV" || s === "UWS" ? s : "ALL") as "ALL" | "WV" | "UWS";
  const { n } = getDb().prepare("SELECT COUNT(*) AS n FROM pull_tickets WHERE status = 'open'").get() as { n: number };
  return {
    role: parseRole(jar.get(ROLE_COOKIE)?.value),
    store,
    shopifyBadge: shopifyBadge(),
    shopifyLive: shopifyMode() === "live",
    shopDomain: shopDomain(),
    openTickets: n,
  };
}
