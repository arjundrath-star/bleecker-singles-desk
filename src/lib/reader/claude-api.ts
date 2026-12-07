import fs from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import type { CardReader, CardReading } from "../ports";
import { parseModelJson } from "./cache";
import { ReaderError } from "./claude-cli";
import { buildPrompt, RETRY_SUFFIX } from "./prompt";

export const API_MODEL = "claude-haiku-5-5";

/** Production path: Anthropic API, image sent as base64. Used when ANTHROPIC_API_KEY is set. */
export class ClaudeApiReader implements CardReader {
  private client = new Anthropic();

  async read(imagePath: string): Promise<CardReading> {
    const data = fs.readFileSync(imagePath).toString("base64");
    const base = buildPrompt("attached to this message").replace("Read the image at attached to this message.", "Read the attached image.");
    let lastErr: unknown;
    for (const prompt of [base, base + RETRY_SUFFIX]) {
      try {
        const msg = await this.client.messages.create({
          model: API_MODEL,
          // Haiku 5.5 thinks by default and thinking counts toward max_tokens.
          // Label reading is simple extraction, so effort stays low.
          max_tokens: 4000,
          output_config: { effort: "low" },
          messages: [{
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: "image/jpeg", data } },
              { type: "text", text: prompt },
            ],
          }],
        });
        if (msg.stop_reason === "refusal") throw new Error("Model declined to read this image");
        const text = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
        return { ...parseModelJson(text), source: "claude-api" };
      } catch (err) {
        lastErr = err;
      }
    }
    throw new ReaderError("Couldn't read this label.", lastErr);
  }
}
