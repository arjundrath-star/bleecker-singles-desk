// Runs the real reader on the 4 photos with --fresh (cache skipped) and
// compares each field to the known values in BUILD_PROMPT.md section 8.1.
import fs from "node:fs";
import path from "node:path";
import { normalizeNumber } from "@/lib/ids";
import { readCard } from "@/lib/reader";
import type { CardReading } from "@/lib/ports";

const fresh = process.argv.includes("--fresh") || !process.argv.includes("--cached");
const SCANS = path.join(process.cwd(), "demo", "assets", "scans");

type Expected = Pick<CardReading, "name" | "number" | "language" | "grader" | "grade" | "cert_number">;
const TRUTH: Record<string, Expected> = {
  "mega-charizard-x-ex-mep-023-psa9.jpg": { name: "Mega Charizard X ex", number: "023", language: "EN", grader: "PSA", grade: "9", cert_number: "168056873" },
  "mega-gengar-ex-m2a-230-psa9-jp.jpg": { name: "Mega Gengar ex", number: "230/193", language: "JP", grader: "PSA", grade: "9", cert_number: "167704134" },
  "emolga-rc23-raw.jpg": { name: "Emolga", number: "RC23", language: "EN", grader: null, grade: null, cert_number: null },
  "tynamo-blk-113-raw.jpg": { name: "Tynamo", number: "113/086", language: "EN", grader: null, grade: null, cert_number: null },
};
const FIELDS = ["name", "number", "language", "grader", "grade", "cert_number"] as const;

function same(field: (typeof FIELDS)[number], got: string | null, want: string | null): boolean {
  if (got == null || want == null) return got == want;
  if (field === "name") return got.trim().toLowerCase() === want.toLowerCase();
  if (field === "number") return normalizeNumber(got) === normalizeNumber(want);
  return got.trim() === want;
}

async function main() {
  const files = Object.keys(TRUTH);
  const results = await Promise.all(
    files.map(async (f) => {
      const t0 = Date.now();
      try {
        const r = await readCard(fs.readFileSync(path.join(SCANS, f)), { fresh });
        return { f, reading: r.reading, ms: Date.now() - t0, error: null as string | null };
      } catch (err) {
        return { f, reading: null, ms: Date.now() - t0, error: (err as Error).message };
      }
    }),
  );

  const lines: string[] = [];
  lines.push(`Reader eval, ${new Date().toISOString()}, ${fresh ? "fresh reads (cache skipped)" : "cached reads"}`);
  lines.push("Number match compares the part before the slash without leading zeros (023 = 23, 230/193 = 230). Name match ignores case.");
  lines.push("");
  let pass = 0, total = 0;
  for (const { f, reading, ms, error } of results) {
    const want = TRUTH[f];
    lines.push(`${f}  (${(ms / 1000).toFixed(1)} s${reading ? `, source ${reading.source}, confidence ${reading.confidence}` : ""})`);
    if (!reading) {
      lines.push(`  FAIL  reader error: ${error}`);
      total += FIELDS.length;
      continue;
    }
    for (const k of FIELDS) {
      const ok = same(k, reading[k], want[k]);
      total++;
      if (ok) pass++;
      lines.push(`  ${ok ? "pass" : "FAIL"}  ${k.padEnd(12)} got ${JSON.stringify(reading[k])}  expected ${JSON.stringify(want[k])}`);
    }
    lines.push("");
  }
  lines.push(`Total: ${pass} of ${total} fields correct.`);
  const text = lines.join("\n") + "\n";
  fs.mkdirSync(path.join(process.cwd(), "demo", "out"), { recursive: true });
  fs.writeFileSync(path.join(process.cwd(), "demo", "out", "reader-eval.txt"), text);
  console.log(text);
  if (pass !== total) process.exitCode = 1;
}

main();
