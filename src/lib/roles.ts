import type { Role } from "./ports";

// Not authentication. A header switch stored in a cookie so the demo can show
// the manager threshold. Production would use Shopify staff accounts and permissions.
export const ROLE_COOKIE = "sd_role";
export const STORE_COOKIE = "sd_store";

export function parseRole(v: string | undefined | null): Role {
  return v === "manager" ? "manager" : "staff";
}

export function roleLabel(r: Role): string {
  return r === "manager" ? "Manager" : "Staff";
}
