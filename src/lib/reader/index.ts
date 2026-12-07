import type { CardReader, CardReading } from "../ports";
import { getCachedReading, preprocess, putCachedReading, sha256 } from "./cache";
import { ClaudeApiReader } from "./claude-api";
import { ClaudeCliReader } from "./claude-cli";

export { ReaderError } from "./claude-cli";

const KEEP_CAPS = new Set(["GX", "EX", "V", "VMAX", "VSTAR", "BREAK", "LV.X", "TAG", "TEAM", "X", "Y"]);

/** Grading labels print names in capitals. Store them the way the card prints them. */
export function normalizeName(name: string): string {
  const letters = name.replace(/[^A-Za-z]/g, "");
  const upper = letters.replace(/[^A-Z]/g, "").length;
  if (letters.length === 0 || upper / letters.length < 0.7) return name.trim();
  return name
    .trim()
    .split(/\s+/)
    .map((w) => (KEEP_CAPS.has(w) || w.length <= 3 || w !== w.toUpperCase() ? w : w.charAt(0) + w.slice(1).toLowerCase().replace(/([-'])(\w)/g, (_m, a, b) => a + b.toUpperCase())))
    .join(" ");
}

function tidy(r: CardReading): CardReading {
  return { ...r, name: normalizeName(r.name), set_name: normalizeName(r.set_name) };
}

export function defaultReader(): CardReader {
  return process.env.ANTHROPIC_API_KEY ? new ClaudeApiReader() : new ClaudeCliReader();
}

export type ReadResult = { reading: CardReading; sha: string; cached: boolean; ms: number };

/** Cache first (key = sha256 of the original bytes), then the model. */
export async function readCard(
  original: Buffer,
  opts: { fresh?: boolean; reader?: CardReader } = {},
): Promise<ReadResult> {
  const t0 = Date.now();
  const sha = sha256(original);
  if (!opts.fresh) {
    const hit = getCachedReading(sha);
    if (hit) return { reading: tidy(hit), sha, cached: true, ms: Date.now() - t0 };
  }
  const file = await preprocess(original, sha);
  const reading = await (opts.reader ?? defaultReader()).read(file);
  putCachedReading(sha, reading);
  return { reading: tidy(reading), sha, cached: false, ms: Date.now() - t0 };
}
