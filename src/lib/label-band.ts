import sharp from "sharp";

/**
 * Finds the grading label's red frame in the top of a slab photo (PSA labels are red).
 * Returns the band as fractions of image height, or null for raw cards / no red frame.
 * Plain pixel math, no model.
 */
export async function findLabelBand(img: Buffer): Promise<{ top: number; bottom: number } | null> {
  const W = 60, H = 80;
  const { data } = await sharp(img).rotate().resize(W, H, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const rows: number[] = [];
  for (let y = 0; y < Math.floor(H * 0.4); y++) {
    let red = 0;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (r > 140 && g < 100 && b < 100 && r - g > 70) red++;
    }
    rows.push(red / W);
  }
  const hits = rows.map((f, y) => (f > 0.18 ? y : -1)).filter((y) => y >= 0);
  if (hits.length < 2) return null;
  const top = hits[0] / H;
  const bottom = (hits[hits.length - 1] + 1) / H;
  if (bottom - top < 0.05 || bottom - top > 0.3) return null;
  return { top, bottom };
}
