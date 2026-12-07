// eBay sold comps. Sample data: illustrative fixtures, not real eBay data.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { repoRoot } from "../db";
import { normalizeNumber, slugify } from "../ids";

export const Fixture = z.object({
  note: z.string(),
  comps: z.array(z.object({ price: z.number(), sold_at: z.string(), title: z.string() })).min(1),
});
export type Fixture = z.infer<typeof Fixture>;

export function fixtureSlug(c: { name: string; number: string; grader: string | null; grade: string | null; language: string }): string {
  const parts = [c.name, normalizeNumber(c.number)];
  if (c.grader) parts.push(`${c.grader}${c.grade ?? ""}`);
  if (c.language === "JP") parts.push("jp");
  return slugify(parts.join(" "));
}

export const fixtureDir = () => path.join(repoRoot(), "data", "fixtures", "ebay_sold");

export function loadFixture(slug: string): Fixture | null {
  const file = path.join(fixtureDir(), `${slug}.json`);
  if (!fs.existsSync(file)) return null;
  return Fixture.parse(JSON.parse(fs.readFileSync(file, "utf8")));
}
