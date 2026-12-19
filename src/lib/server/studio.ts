import sharp from "sharp";

/**
 * "Studio" cut-out for product shots and flat-lays on a plain background.
 * Flood-fills the background from the image border (so a white shirt on a white table keeps its inside),
 * feathers the edge, trims to the garment and returns a transparent PNG.
 * Returns null when the background is busy (a photo of a room, a person) — the browser model handles those.
 */
export async function studioCutout(input: Buffer): Promise<Buffer | null> {
  const { data, info } = await sharp(input).rotate().resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height, C = 4;
  if (w < 40 || h < 40) return null;

  // Background colour = median of the border.
  const border: number[] = [];
  const push = (x: number, y: number) => border.push((y * w + x) * C);
  for (let x = 0; x < w; x += 2) { push(x, 0); push(x, 1); push(x, h - 1); push(x, h - 2); }
  for (let y = 0; y < h; y += 2) { push(0, y); push(1, y); push(w - 1, y); push(w - 2, y); }
  const med = (k: number) => { const v = border.map((i) => data[i + k]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const bg = [med(0), med(1), med(2)];
  const dist = (i: number) => Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]);
  const uniform = border.filter((i) => dist(i) < 42).length / border.length;
  if (uniform < 0.8) return null;

  // Flood fill from every border pixel that looks like background.
  const T = 46;
  const seen = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let qh = 0, qt = 0;
  const seed = (p: number) => { if (!seen[p] && dist(p * C) < T) { seen[p] = 1; queue[qt++] = p; } };
  for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
  while (qh < qt) {
    const p = queue[qh++], x = p % w, y = (p / w) | 0;
    if (x > 0) seed(p - 1);
    if (x < w - 1) seed(p + 1);
    if (y > 0) seed(p - w);
    if (y < h - 1) seed(p + w);
  }
  const removed = qt / (w * h);
  if (removed < 0.06 || removed > 0.96) return null;

  // Soft alpha: 0 on background, ramp near the threshold so edges are not jagged.
  const alpha = Buffer.alloc(w * h);
  for (let p = 0; p < w * h; p++) alpha[p] = seen[p] ? 0 : 255;
  const soft = await sharp(alpha, { raw: { width: w, height: h, channels: 1 } }).blur(1.1).toColourspace("b-w").extractChannel(0).raw().toBuffer();
  if (soft.length !== w * h) return null;

  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = soft[y * w + x];
    data[(y * w + x) * C + 3] = a;
    if (a > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 <= x0 || y1 <= y0) return null;
  const pad = 4;
  const left = Math.max(0, x0 - pad), top = Math.max(0, y0 - pad);
  return sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left, top, width: Math.min(w - left, x1 - x0 + pad * 2), height: Math.min(h - top, y1 - y0 + pad * 2) })
    .png({ compressionLevel: 8 }).toBuffer();
}
