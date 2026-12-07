import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { z } from "zod";
import { repoRoot } from "../db";
import type { CardReading } from "../ports";

export const ReadingSchema = z.object({
  name: z.string().min(1),
  set_name: z.string().nullable().transform((v) => v ?? ""),
  number: z.string().min(1),
  language: z.enum(["EN", "JP"]),
  grader: z.enum(["PSA", "BGS", "CGC"]).nullable(),
  grade: z.union([z.string(), z.number()]).nullable().transform((v) => (v == null ? null : String(v))),
  cert_number: z.union([z.string(), z.number()]).nullable().transform((v) => (v == null ? null : String(v))),
  confidence: z
    .union([z.number(), z.string().regex(/^\s*(0(\.\d+)?|1(\.0+)?)\s*$/)])
    .transform((v) => Number(v))
    .pipe(z.number().min(0).max(1)),
});

export const CachedReading = ReadingSchema.extend({
  source: z.enum(["claude-cli", "claude-api", "claude-code-session"]),
});

export function sha256(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export const readingsDir = () => path.join(repoRoot(), "data", "cache", "readings");

export function getCachedReading(sha: string): CardReading | null {
  const file = path.join(readingsDir(), `${sha}.json`);
  if (!fs.existsSync(file)) return null;
  const parsed = CachedReading.safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
  return parsed.success ? (parsed.data as CardReading) : null;
}

export function putCachedReading(sha: string, r: CardReading) {
  fs.mkdirSync(readingsDir(), { recursive: true });
  fs.writeFileSync(path.join(readingsDir(), `${sha}.json`), JSON.stringify(r, null, 2) + "\n");
}

/** EXIF rotate, long edge 1568 px, JPEG q85, no metadata. */
export async function preprocess(original: Buffer, sha: string): Promise<string> {
  const out = path.join("/tmp", `sd-scan-${sha}.jpg`);
  if (!fs.existsSync(out)) {
    await sharp(original)
      .rotate()
      .resize({ width: 1568, height: 1568, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toFile(out);
  }
  return out;
}

/** Strip code fences and parse the model's JSON. Throws on malformed output. */
export function parseModelJson(text: string): z.infer<typeof ReadingSchema> {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("No JSON object in reader output");
  return ReadingSchema.parse(JSON.parse(cleaned.slice(start, end + 1)));
}
