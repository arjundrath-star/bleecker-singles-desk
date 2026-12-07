import type { CardReader, CardReading } from "../ports";
import { getCachedReading, preprocess, putCachedReading, sha256 } from "./cache";
import { ClaudeApiReader } from "./claude-api";
import { ClaudeCliReader } from "./claude-cli";

export { ReaderError } from "./claude-cli";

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
    if (hit) return { reading: hit, sha, cached: true, ms: Date.now() - t0 };
  }
  const file = await preprocess(original, sha);
  const reading = await (opts.reader ?? defaultReader()).read(file);
  putCachedReading(sha, reading);
  return { reading, sha, cached: false, ms: Date.now() - t0 };
}
