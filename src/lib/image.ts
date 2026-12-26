/**
 * Downscales an image to a compact data URL so it can live in the Realtime Database.
 *
 * The alpha channel is preserved (WebP, with a PNG fallback), so a PNG/WebP sticker or portrait
 * sent without a background keeps its transparent background instead of being flattened onto a
 * solid colour.
 */
export async function compressImage(file: File, max = 1000, limit = 380000): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("not-image");
  const bitmap = await createImageBitmap(file);
  let size = max;
  for (const quality of [0.85, 0.75, 0.65, 0.55, 0.45]) {
    const k = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bitmap.width * k);
    c.height = Math.round(bitmap.height * k);
    const g = c.getContext("2d")!;
    g.clearRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = "high";
    g.drawImage(bitmap, 0, 0, c.width, c.height);
    const url = c.toDataURL("image/webp", quality);
    // some very old browsers silently return a PNG; keep trying smaller sizes in that case
    if (url.length < limit && url.startsWith("data:image/webp")) return url;
    size = Math.round(size * 0.75);
  }
  // last resort: lossless PNG (still transparent, just heavier)
  const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bitmap.width * k);
  c.height = Math.round(bitmap.height * k);
  c.getContext("2d")!.drawImage(bitmap, 0, 0, c.width, c.height);
  const png = c.toDataURL("image/png");
  if (png.length < Math.max(limit, 400000)) return png;
  throw new Error("too-large");
}

/**
 * Encodes a big photo (a member's card background) at the highest quality that still fits the
 * budget.
 *
 * Unlike `compressImage`, the resolution is kept and only the quality is lowered first: dropping
 * the pixel count is what makes a photo look soft and washed out, so it happens only when even the
 * lowest usable quality does not fit.
 */
export async function compressPhoto(file: File, max = 1200, limit = 200000): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("not-image");
  const bitmap = await createImageBitmap(file);
  const longest = Math.max(bitmap.width, bitmap.height);
  const QUALITIES = [0.94, 0.9, 0.86, 0.82, 0.78, 0.74];
  for (const scale of [1, 0.85, 0.7]) {
    // always use the full requested size unless the user's file is smaller than it
    const k = Math.min(1, (max * scale) / longest);
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bitmap.width * k));
    c.height = Math.max(1, Math.round(bitmap.height * k));
    const g = c.getContext("2d")!;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(bitmap, 0, 0, c.width, c.height);
    for (const quality of QUALITIES) {
      const url = c.toDataURL("image/webp", quality);
      // a browser without WebP encoding silently returns a PNG; stop and try that instead
      if (!url.startsWith("data:image/webp")) {
        if (url.length <= limit) return url;
        break;
      }
      if (url.length <= limit) return url;
    }
  }
  throw new Error("too-large");
}
