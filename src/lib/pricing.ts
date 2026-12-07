// Pricing math. Pure functions, no I/O. Amounts are in dollars.

/**
 * Store markup applied on top of the market reference (TCGplayer market for
 * raw cards, median sold slab for graded cards). Covers card show and case
 * overhead. Change it here; every suggestion and explanation follows it.
 */
export const STORE_MARKUP = 0.05;

const DAY_MS = 86_400_000;

export type Comp = { price: number; sold_at: string; title?: string };

export type CompSuggestion = {
  suggested: number;
  median: number;
  windowDays: 30 | 45;
  used: Comp[];
  dropped: Comp[];
  explanation: string;
};

export type MarketSuggestion = { suggested: number; market: number; explanation: string };

/** Price ladder: nearest $1 under $50, nearest $5 under $500, else nearest $10. */
export function ladder(x: number): number {
  if (x < 50) return Math.round(x);
  if (x < 500) return Math.round(x / 5) * 5;
  return Math.round(x / 10) * 10;
}

export function median(xs: number[]): number {
  if (xs.length === 0) throw new Error("median of empty list");
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Quantile with linear interpolation between closest ranks. */
export function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

function ageDays(soldAt: string, today: Date): number {
  return (today.getTime() - new Date(soldAt + (soldAt.length === 10 ? "T12:00:00Z" : "")).getTime()) / DAY_MS;
}

export function fmtDollars(x: number, alwaysCents = false): string {
  const whole = Math.abs(x - Math.round(x)) < 1e-9;
  if (whole && !alwaysCents) return "$" + Math.round(x).toLocaleString("en-US");
  return "$" + x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const markupLabel = () => `Store markup ${Math.round(STORE_MARKUP * 100)}%.`;

export function suggestFromComps(
  comps: Comp[],
  today: Date,
  noun = "sold slabs",
): CompSuggestion | null {
  const within = (d: number) => comps.filter((c) => {
    const a = ageDays(c.sold_at, today);
    return a >= -1 && a <= d;
  });
  let windowDays: 30 | 45 = 30;
  let pool = within(30);
  if (pool.length < 4) {
    windowDays = 45;
    pool = within(45);
  }
  if (pool.length === 0) return null;

  let used = pool;
  let dropped: Comp[] = [];
  if (pool.length >= 4) {
    const s = pool.map((c) => c.price).sort((a, b) => a - b);
    const q1 = quantile(s, 0.25);
    const q3 = quantile(s, 0.75);
    const iqr = q3 - q1;
    const lo = q1 - 1.5 * iqr;
    const hi = q3 + 1.5 * iqr;
    used = pool.filter((c) => c.price >= lo && c.price <= hi);
    dropped = pool.filter((c) => c.price < lo || c.price > hi);
  }
  const med = median(used.map((c) => c.price));
  const suggested = ladder(med * (1 + STORE_MARKUP));
  const explanation = `Median of ${used.length} ${noun} in the last ${windowDays} days: ${fmtDollars(med)}. ${markupLabel()} Rounded to ${fmtDollars(suggested)}.`;
  return { suggested, median: med, windowDays, used, dropped, explanation };
}

export function suggestFromMarket(market: number): MarketSuggestion {
  const suggested = ladder(market * (1 + STORE_MARKUP));
  const explanation = `TCGplayer market: ${fmtDollars(market, true)}. ${markupLabel()} Rounded to ${fmtDollars(suggested)}.`;
  return { suggested, market, explanation };
}

export const toCents = (dollars: number) => Math.round(dollars * 100);
export const toDollars = (cents: number) => cents / 100;
