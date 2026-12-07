import { execFile as nodeExecFile } from "node:child_process";
import os from "node:os";
import { z } from "zod";
import type { CardReader, CardReading } from "../ports";
import { parseModelJson } from "./cache";
import { buildPrompt, RETRY_SUFFIX } from "./prompt";

type ExecFn = (
  file: string,
  args: string[],
  opts: { cwd: string; timeout: number; maxBuffer: number },
  cb: (err: Error | null, stdout: string, stderr: string) => void,
) => unknown;

export class ReaderError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = "ReaderError";
  }
}

const CliEnvelope = z.object({ result: z.string(), is_error: z.boolean().optional() }).passthrough();

/** Reads a label with the local Claude Code CLI on Haiku. */
export class ClaudeCliReader implements CardReader {
  constructor(private exec: ExecFn = nodeExecFile as unknown as ExecFn) {}

  private run(prompt: string): Promise<string> {
    return new Promise((resolve, reject) => {
      this.exec(
        "claude",
        ["-p", prompt, "--model", "haiku", "--output-format", "json", "--allowedTools", "Read"],
        { cwd: os.tmpdir(), timeout: 120_000, maxBuffer: 10 * 1024 * 1024 },
        (err, stdout) => (err ? reject(err) : resolve(String(stdout))),
      );
    });
  }

  async read(imagePath: string): Promise<CardReading> {
    const base = buildPrompt(imagePath);
    let lastErr: unknown;
    for (const prompt of [base, base + RETRY_SUFFIX]) {
      try {
        const env = CliEnvelope.parse(JSON.parse(await this.run(prompt)));
        if (env.is_error) throw new Error(env.result);
        return { ...parseModelJson(env.result), source: "claude-cli" };
      } catch (err) {
        lastErr = err;
      }
    }
    throw new ReaderError("Couldn't read this label.", lastErr);
  }
}
