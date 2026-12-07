import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseModelJson, putCachedReading, sha256 } from "@/lib/reader/cache";
import { ClaudeCliReader } from "@/lib/reader/claude-cli";
import { readCard } from "@/lib/reader";

const good = {
  name: "Emolga", set_name: "Legendary Treasures", number: "RC23/RC25", language: "EN",
  grader: null, grade: null, cert_number: null, confidence: 0.95,
};

describe("parseModelJson", () => {
  it("accepts fenced JSON", () => {
    expect(parseModelJson("```json\n" + JSON.stringify(good) + "\n```").name).toBe("Emolga");
  });
  it("rejects malformed output", () => {
    expect(() => parseModelJson("I think this is an Emolga card.")).toThrow();
    expect(() => parseModelJson(JSON.stringify({ ...good, language: "German" }))).toThrow();
    expect(() => parseModelJson(JSON.stringify({ ...good, confidence: 3 }))).toThrow();
    expect(() => parseModelJson(JSON.stringify({ ...good, grader: "SGC" }))).toThrow();
    expect(() => parseModelJson('{"name": "Emolga",')).toThrow();
  });
});

describe("ClaudeCliReader", () => {
  it("retries once, then throws a typed error", async () => {
    const exec = vi.fn((_f, _a, _o, cb) => cb(null, JSON.stringify({ result: "not json" }), ""));
    await expect(new ClaudeCliReader(exec).read("/tmp/x.jpg")).rejects.toThrow("Couldn't read this label.");
    expect(exec).toHaveBeenCalledTimes(2);
    expect(exec.mock.calls[1][1][1]).toMatch(/Return only the JSON object\.$/);
  });

  it("parses the CLI JSON envelope", async () => {
    const exec = vi.fn((_f, _a, _o, cb) => cb(null, JSON.stringify({ result: JSON.stringify(good) }), ""));
    const r = await new ClaudeCliReader(exec).read("/tmp/x.jpg");
    expect(r).toMatchObject({ name: "Emolga", source: "claude-cli" });
    expect(exec.mock.calls[0][1]).toEqual(expect.arrayContaining(["--model", "haiku", "--output-format", "json", "--allowedTools", "Read"]));
  });
});

describe("readCard cache", () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "sd-test-"));
    vi.spyOn(process, "cwd").mockReturnValue(dir);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("a cache hit never calls the CLI", async () => {
    const bytes = Buffer.from("fake image bytes for the cache test");
    putCachedReading(sha256(bytes), { ...good, language: "EN", source: "claude-cli" });
    const exec = vi.fn();
    const r = await readCard(bytes, { reader: new ClaudeCliReader(exec) });
    expect(r.cached).toBe(true);
    expect(r.reading.name).toBe("Emolga");
    expect(exec).not.toHaveBeenCalled();
  });
});

describe("normalizeName", async () => {
  const { normalizeName } = await import("@/lib/reader");
  it("turns label capitals into card capitalization", () => {
    expect(normalizeName("MEGA CHARIZARD X ex")).toBe("Mega Charizard X ex");
    expect(normalizeName("MEGA GENGAR ex")).toBe("Mega Gengar ex");
    expect(normalizeName("Emolga")).toBe("Emolga");
  });
});
