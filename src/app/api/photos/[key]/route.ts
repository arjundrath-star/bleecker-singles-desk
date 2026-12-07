import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { getDb, repoRoot } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Serves local scan photos: card-<id> for listed cards, <sha256> for a fresh upload.
export async function GET(req: Request, ctx: { params: Promise<{ key: string }> }) {
  const { key } = await ctx.params;
  let file: string | null = null;
  const m = /^card-(\d+)$/.exec(key);
  if (m) {
    const row = getDb().prepare("SELECT photo_path FROM cards WHERE id = ?").get(Number(m[1])) as { photo_path: string | null } | undefined;
    if (row?.photo_path) file = path.resolve(repoRoot(), row.photo_path);
  } else if (/^[a-f0-9]{64}$/.test(key)) {
    file = path.join(repoRoot(), "data", "uploads", `${key}.jpg`);
  }
  if (!file || !fs.existsSync(file)) return new Response("Not found", { status: 404 });
  const w = Number(new URL(req.url).searchParams.get("w") ?? 0);
  const img = sharp(file).rotate();
  const buf = await (w > 0 ? img.resize({ width: Math.min(w, 1600) }) : img).jpeg({ quality: 82 }).toBuffer();
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=3600" } });
}
