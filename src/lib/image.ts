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
